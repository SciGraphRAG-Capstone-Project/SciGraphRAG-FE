import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { session } from './session';
import type { Envelope, Session } from '../types';
type SessionRequest = InternalAxiosRequestConfig & {
  sessionRetried?: boolean;
  sessionIdentityVersion?: number;
};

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
        : status === 403
          ? 'You do not have access to this operation.'
          : status === 409
            ? 'This operation conflicts with the current state. Refresh and try again.'
            : status === 422
              ? 'Check the highlighted fields and try again.'
              : status === 429
                ? 'Too many requests. Please wait before trying again.'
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
  let refreshing: Promise<void> | null = null;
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
    // PDF uploads cross Vercel's external rewrite and Railway before Core accepts them.
    // Keep ordinary API calls short while allowing this multipart request to finish.
    config.timeout =
      config.method?.toLowerCase() === 'post' &&
      /^\/api\/v1\/projects\/[^/]+\/papers\/upload$/.test(pathname)
        ? 105_000
        : config.method?.toLowerCase() === 'post' &&
            /^\/api\/v1\/projects\/[^/]+\/chat-sessions\/[^/]+\/messages$/.test(pathname)
          ? 145_000
          : config.method?.toLowerCase() === 'post' &&
              /^\/api\/v1\/projects\/[^/]+\/graph\/hidden-paths(?:\/overview)?$/.test(pathname)
            ? 29_000
            : 20_000;
    config.maxRedirects = 0;
    delete config.auth;
    // Strip caller credentials, then attach only the trusted in-memory access token.
    for (const header of Object.keys(config.headers)) {
      if (/^(authorization|cookie|x-internal.*|x-service.*)$/i.test(header))
        config.headers.delete(header);
    }
    if (
      session.get() &&
      !/^\/api\/v1\/auth\/(?:login|register|google|token\/refresh|password-reset\/(?:request|confirm)|email-verifications\/(?:confirm|resend))$/.test(
        pathname,
      )
    ) {
      // Current-device logout authenticates with its protected refresh cookie.
      if (pathname !== '/api/v1/auth/logout')
        config.headers.set('Authorization', `Bearer ${session.get()}`);
      (config as SessionRequest).sessionIdentityVersion = session.identityVersion();
    }
    config.headers.set('X-Correlation-ID', crypto.randomUUID());
    return config;
  });
  client.interceptors.response.use(
    (response) => {
      const version = (response.config as SessionRequest).sessionIdentityVersion;
      if (version !== undefined && version !== session.identityVersion())
        return Promise.reject(new ApiError('SESSION_CHANGED', 401));
      return response;
    },
    async (error: unknown) => {
      if (error instanceof ApiError) return Promise.reject(error);
      const status = axios.isAxiosError(error) ? (error.response?.status ?? 0) : 0;
      const config = (axios.isAxiosError(error) ? error.config : undefined) as
        SessionRequest | undefined;
      const data: unknown = axios.isAxiosError(error) ? error.response?.data : undefined;
      const body =
        typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
      // A rejected provider credential is distinct from an expired SciGraph session.
      const rejectedGoogleLink =
        config?.url === '/api/v1/auth/google/link' && body.errorCode === 'INVALID_CREDENTIALS';
      if (
        status === 401 &&
        config?.sessionIdentityVersion !== undefined &&
        config.sessionIdentityVersion !== session.identityVersion()
      )
        return Promise.reject(new ApiError('SESSION_CHANGED', 401));
      if (
        status === 401 &&
        config &&
        !rejectedGoogleLink &&
        session.get() &&
        (!config.url?.startsWith('/api/v1/auth/') ||
          config.url === '/api/v1/auth/logout-all' ||
          config.url === '/api/v1/auth/google/link') &&
        !config.sessionRetried
      ) {
        const revision = session.revision();
        refreshing ??= client
          .post<Envelope<Session>>('/api/v1/auth/token/refresh')
          .then((response) => {
            if (session.revision() !== revision) throw new ApiError('SESSION_CHANGED', 401);
            session.rotate(response.data.data.accessToken);
          })
          .catch((failure: unknown) => {
            if (session.revision() === revision) session.set(null);
            throw failure;
          })
          .finally(() => {
            refreshing = null;
          });
        await refreshing;
        config.sessionRetried = true;
        return client.request(config);
      }
      if (status === 401 && config?.sessionRetried && !rejectedGoogleLink) session.set(null);
      const code =
        typeof body.errorCode === 'string' && /^[A-Z_]{1,80}$/.test(body.errorCode)
          ? body.errorCode
          : status
            ? 'REQUEST_FAILED'
            : axios.isAxiosError(error) && error.code === 'ECONNABORTED'
              ? 'REQUEST_TIMEOUT'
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

export const api = createApiClient(
  import.meta.env.VITE_API_BASE_URL ??
    (import.meta.env.PROD ? window.location.origin : 'http://localhost:8080'),
);
export { session } from './session';
export const commandHeaders = (key: string) => ({ headers: { 'Idempotency-Key': key } });
