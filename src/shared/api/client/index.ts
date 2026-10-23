import axios, { type AxiosInstance } from 'axios';

export interface ApiValidationDetail {
  readonly field: string;
  readonly reason: string;
}

// Client retention bound; the contract does not specify a maximum detail count.
const MAX_VALIDATION_DETAILS = 50;

function isValidationText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.length <= maxLength * 2 &&
    Array.from(value).length <= maxLength &&
    Boolean(value.trim()) &&
    !/\p{Cc}/u.test(value)
  );
}

function decodeValidationDetails(value: unknown): readonly ApiValidationDetail[] {
  if (!Array.isArray(value) || value.length > MAX_VALIDATION_DETAILS) return [];

  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return [];
    const { field, reason } = entry as Record<string, unknown>;
    if (!isValidationText(field, 200) || !isValidationText(reason, 500)) {
      return [];
    }
    // Still untrusted text: features match known fields and render reasons as plain text.
    return [{ field, reason }];
  });
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status = 0,
    readonly correlationId?: string,
    readonly details: readonly ApiValidationDetail[] = [],
  ) {
    super(
      status === 401
        ? 'Please sign in to continue.'
        : 'The request could not be completed. Please try again.',
    );
    this.name = 'ApiError';
  }
}

export function createApiClient(gatewayOrigin: string): AxiosInstance {
  let gateway: URL;
  try {
    gateway = new URL(gatewayOrigin);
  } catch {
    throw new ApiError('CLIENT_CONFIGURATION_ERROR');
  }
  if (
    !['http:', 'https:'].includes(gateway.protocol) ||
    gateway.username ||
    gateway.password ||
    gateway.pathname !== '/' ||
    gateway.search ||
    gateway.hash
  ) {
    throw new ApiError('CLIENT_CONFIGURATION_ERROR');
  }
  const client = axios.create({
    baseURL: gateway.origin,
    timeout: 20_000,
    withCredentials: true,
  });
  client.interceptors.request.use((config) => {
    const path = config.url ?? '';
    const pathname = path.split('?')[0];
    if (
      config.baseURL !== gateway.origin ||
      !path.startsWith('/api/v1/') ||
      /[\\#\s]/.test(path) ||
      /%(?:2e|2f|5c)/i.test(pathname) ||
      pathname.split('/').some((segment) => segment === '.' || segment === '..')
    ) {
      throw new ApiError('CLIENT_REQUEST_BLOCKED');
    }
    config.withCredentials = true;
    config.timeout = 20_000;
    config.maxRedirects = 0;
    delete config.auth;
    // Authentication is intentionally deferred; do not forward caller-supplied credentials.
    for (const header of Object.keys(config.headers)) {
      if (/^(authorization|cookie|x-internal.*|x-service.*)$/i.test(header))
        config.headers.delete(header);
    }
    config.headers.set('X-Correlation-ID', crypto.randomUUID());
    return config;
  });
  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      if (error instanceof ApiError) return Promise.reject(error);
      const status = axios.isAxiosError(error) ? (error.response?.status ?? 0) : 0;
      const data: unknown = axios.isAxiosError(error) ? error.response?.data : undefined;
      const body =
        typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
      const code =
        typeof body.errorCode === 'string' && /^[A-Z_]{1,80}$/.test(body.errorCode)
          ? body.errorCode
          : status
            ? 'REQUEST_FAILED'
            : 'NETWORK_ERROR';
      const correlationId =
        typeof body.correlationId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.correlationId)
          ? body.correlationId
          : undefined;
      const details =
        status === 422 && code === 'VALIDATION_ERROR' ? decodeValidationDetails(body.details) : [];
      return Promise.reject(new ApiError(code, status, correlationId, details));
    },
  );
  return client;
}

export const api = createApiClient(import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080');
