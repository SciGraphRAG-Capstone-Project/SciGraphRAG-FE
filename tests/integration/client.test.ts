import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ApiError, api, createApiClient } from '@/shared/api/client';

const origin = 'http://localhost:8080';
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Shared Gateway client', () => {
  it('uses the public Gateway, protected cookies, finite timeout, and correlation', async () => {
    server.use(
      http.get(`${origin}/api/v1/plans`, ({ request }) => {
        expect(request.headers.get('x-correlation-id')).toMatch(/^[a-f0-9-]{36}$/i);
        expect(request.headers.get('authorization')).toBeNull();
        expect(request.headers.get('x-service-secret')).toBeNull();
        return HttpResponse.json({ code: 200, message: 'Success', data: [] });
      }),
    );
    const response = await api.get('/api/v1/plans', {
      withCredentials: false,
      timeout: 0,
      headers: { Authorization: 'Bearer caller-value', 'X-Service-Secret': 'caller-value' },
    });
    expect(response.config.withCredentials).toBe(true);
    expect(response.config.timeout).toBe(20_000);
    expect(response.data).toEqual({ code: 200, message: 'Success', data: [] });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    'https://other.example/api/v1/plans',
    '//other.example/api/v1/plans',
    '/internal/v1/graph/query',
    '/api/v1/../internal',
    '/api/v1/%2e%2e/internal',
    '/api/v1/projects\\private',
    '/api/v1/plans#private',
    '/api/v1/projects/%2fprivate',
    '/api/v1/projects/./private',
    '',
  ])('rejects an unsafe path before transport: %s', async (path) => {
    const adapter = vi.fn();
    const client = createApiClient(origin);
    await expect(client.get(path, { adapter })).rejects.toMatchObject({
      code: 'CLIENT_REQUEST_BLOCKED',
    });
    expect(adapter).not.toHaveBeenCalled();
  });

  it('rejects a per-request origin override before transport', async () => {
    const adapter = vi.fn();
    const client = createApiClient(origin);
    await expect(
      client.get('/api/v1/plans', { baseURL: 'https://other.example', adapter }),
    ).rejects.toMatchObject({ code: 'CLIENT_REQUEST_BLOCKED' });
    expect(adapter).not.toHaveBeenCalled();
  });

  it.each([
    'invalid',
    'file:///tmp',
    'https://user:secret@example.com',
    'https://example.com/api/v1',
    'https://example.com?secret=x',
    'https://example.com#private',
  ])('rejects invalid Gateway configuration: %s', (origin) => {
    expect(() => createApiClient(origin)).toThrow(ApiError);
  });

  it('returns a safe contract error without raw response, credentials, or transport internals', async () => {
    server.use(
      http.get(`${origin}/api/v1/plans`, () =>
        HttpResponse.json(
          {
            code: 403,
            errorCode: 'ACCESS_DENIED',
            message: 'SQL /internal/trace credential=secret',
            path: '/api/v1/plans',
            timestamp: '2026-10-20T18:00:00Z',
            correlationId: '11111111-1111-4111-8111-111111111111',
          },
          { status: 403 },
        ),
      ),
    );
    const client = createApiClient(origin);
    const error: unknown = await client.get('/api/v1/plans').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'ACCESS_DENIED',
      status: 403,
      correlationId: '11111111-1111-4111-8111-111111111111',
    });
    expect(String(error)).not.toMatch(/SQL|internal|secret/);
    expect(JSON.stringify(error)).not.toMatch(/config|response|request|credential/);
  });

  it('handles a rejected authentication response without retry or fabricated sign-in', async () => {
    let requests = 0;
    server.use(
      http.get(`${origin}/api/v1/users/me`, () => {
        requests += 1;
        return HttpResponse.json(
          {
            code: 401,
            errorCode: 'AUTHENTICATION_REQUIRED',
            message: 'Authentication required',
            path: '/api/v1/users/me',
            timestamp: '2026-10-20T18:00:00Z',
          },
          { status: 401 },
        );
      }),
    );
    const client = createApiClient(origin);
    await expect(client.get('/api/v1/users/me')).rejects.toMatchObject({
      code: 'AUTHENTICATION_REQUIRED',
      status: 401,
      message: 'Please sign in to continue.',
    });
    expect(requests).toBe(1);
  });

  it('sanitizes malformed server errors and correlation values', async () => {
    server.use(
      http.get(`${origin}/api/v1/plans`, () =>
        HttpResponse.json(
          { errorCode: 'raw stack trace', correlationId: '<script>secret</script>' },
          { status: 500 },
        ),
      ),
    );
    await expect(createApiClient(origin).get('/api/v1/plans')).rejects.toMatchObject({
      code: 'REQUEST_FAILED',
      status: 500,
      correlationId: undefined,
    });
    server.use(
      http.get(
        `${origin}/api/v1/plans`,
        () => new HttpResponse('provider stack trace', { status: 502 }),
      ),
    );
    await expect(createApiClient(origin).get('/api/v1/plans')).rejects.toMatchObject({
      code: 'REQUEST_FAILED',
      status: 502,
    });
  });

  it('normalizes network failures and unexpected adapter failures', async () => {
    server.use(http.get(`${origin}/api/v1/plans`, () => HttpResponse.error()));
    await expect(createApiClient(origin).get('/api/v1/plans')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
    await expect(
      createApiClient(origin).get('/api/v1/plans', {
        adapter: () => Promise.reject(new Error('provider detail secret')),
      }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});
