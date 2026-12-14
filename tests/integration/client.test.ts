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
      http.get(`${origin}/api/v1/research-domains`, ({ request }) => {
        expect(request.headers.get('x-correlation-id')).toMatch(/^[a-f0-9-]{36}$/i);
        expect(request.headers.get('authorization')).toBeNull();
        expect(request.headers.get('x-service-secret')).toBeNull();
        return HttpResponse.json({ code: 200, message: 'Success', data: [] });
      }),
    );
    const response = await api.get('/api/v1/research-domains', {
      withCredentials: false,
      timeout: 0,
      headers: {
        Authorization: 'Bearer caller-value',
        'X-Service-Secret': 'caller-value',
      },
    });
    expect(response.config.withCredentials).toBe(true);
    expect(response.config.timeout).toBe(20_000);
    expect(response.data).toEqual({ code: 200, message: 'Success', data: [] });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('allows the PDF upload request to finish while keeping ordinary requests short', async () => {
    const uploadPath = '/api/v1/projects/123e4567-e89b-12d3-a456-426614174000/papers/upload';
    const client = createApiClient(origin);
    const response = await client.post(uploadPath, undefined, {
      timeout: 0,
      adapter: async (config) => ({
        config,
        data: {},
        status: 202,
        statusText: 'Accepted',
        headers: {},
      }),
    });

    expect(response.config.timeout).toBe(105_000);
  });

  it('waits for a chat answer beyond the ordinary request timeout', async () => {
    const client = createApiClient(origin);
    const response = await client.post(
      '/api/v1/projects/123e4567-e89b-12d3-a456-426614174000/chat-sessions/123e4567-e89b-12d3-a456-426614174001/messages',
      { content: 'How are these entities connected?', mode: 'GRAPH' },
      {
        timeout: 0,
        adapter: async (config) => ({
          config,
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
        }),
      },
    );
    expect(response.config.timeout).toBe(145_000);
  });

  it.each(['hidden-paths', 'hidden-paths/overview'])(
    'allows graph %s more time within the gateway limit',
    async (endpoint) => {
      const client = createApiClient(origin);
      const response = await client.post(
        `/api/v1/projects/123e4567-e89b-12d3-a456-426614174000/graph/${endpoint}`,
        {},
        {
          timeout: 0,
          adapter: async (config) => ({
            config,
            data: {},
            status: 200,
            statusText: 'OK',
            headers: {},
          }),
        },
      );
      expect(response.config.timeout).toBe(29_000);
    },
  );

  it('reports a timed-out request distinctly from a connection failure', async () => {
    await expect(
      createApiClient(origin).post(
        '/api/v1/projects/123e4567-e89b-12d3-a456-426614174000/graph/hidden-paths/overview',
        {},
        {
          adapter: async (config) => {
            throw Object.assign(new Error('timed out'), {
              isAxiosError: true,
              code: 'ECONNABORTED',
              config,
            });
          },
        },
      ),
    ).rejects.toMatchObject({ code: 'REQUEST_TIMEOUT' });
  });

  it.each([
    'https://other.example/api/v1/research-domains',
    '//other.example/api/v1/research-domains',
    '/internal/v1/graph/query',
    '/api/v1/../internal',
    '/api/v1/%2e%2e/internal',
    '/api/v1/projects\\private',
    '/api/v1/research-domains#private',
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
      client.get('/api/v1/research-domains', {
        baseURL: 'https://other.example',
        adapter,
      }),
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
      http.get(`${origin}/api/v1/research-domains`, () =>
        HttpResponse.json(
          {
            code: 403,
            errorCode: 'ACCESS_DENIED',
            message: 'SQL /internal/trace credential=secret',
            path: '/api/v1/research-domains',
            timestamp: '2026-10-20T18:00:00Z',
            correlationId: '11111111-1111-4111-8111-111111111111',
          },
          { status: 403 },
        ),
      ),
    );
    const client = createApiClient(origin);
    const error: unknown = await client
      .get('/api/v1/research-domains')
      .catch((caught: unknown) => caught);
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

  it('preserves validation fields and plain-text reasons without rejected values or extra properties', async () => {
    server.use(
      http.post(`${origin}/api/v1/auth/register`, () =>
        HttpResponse.json(
          {
            code: 422,
            errorCode: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            path: '/api/v1/auth/register',
            timestamp: '2026-10-23T18:00:00Z',
            details: [
              {
                field: 'email',
                reason: 'Enter an email address.',
                rejectedValue: 'private-input',
                internalTrace: 'private-trace',
              },
              {
                field: 'displayName',
                reason: '<strong>Choose a display name.</strong>',
              },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    const error: unknown = await createApiClient(origin)
      .post('/api/v1/auth/register', {})
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
    if (!(error instanceof ApiError)) throw new Error('Expected a normalized API error');
    expect(error.details).toEqual([
      { field: 'email', reason: 'Enter an email address.' },
      {
        field: 'displayName',
        reason: '<strong>Choose a display name.</strong>',
      },
    ]);
    expect(JSON.stringify(error)).not.toMatch(
      /private-input|private-trace|rejectedValue|internalTrace/,
    );
  });

  it('drops malformed, oversized, and control-character validation entries while retaining valid entries', async () => {
    const boundaryDetail = { field: 'f'.repeat(200), reason: 'r'.repeat(500) };
    const unicodeBoundaryDetail = { field: '𐐀'.repeat(200), reason: '🙂'.repeat(500) };
    server.use(
      http.post(`${origin}/api/v1/auth/register`, () =>
        HttpResponse.json(
          {
            errorCode: 'VALIDATION_ERROR',
            details: [
              null,
              [],
              'invalid',
              {},
              { field: 1, reason: 'Invalid field' },
              { field: 'email', reason: null },
              { field: '', reason: 'Missing field' },
              { field: '   ', reason: 'Missing field' },
              { field: 'email', reason: '' },
              { field: 'email', reason: '   ' },
              { field: 'f'.repeat(201), reason: 'Too long' },
              { field: 'email', reason: 'r'.repeat(501) },
              { field: '𐐀'.repeat(201), reason: 'Too long' },
              { field: 'email', reason: '🙂'.repeat(501) },
              { field: 'email\u0000', reason: 'Contains a control character' },
              { field: 'email', reason: 'Invalid\r\nvalue' },
              { field: 'email', reason: 'Invalid\u007fvalue' },
              { field: 'email', reason: 'Invalid\u0085value' },
              boundaryDetail,
              unicodeBoundaryDetail,
              { field: 'email', reason: 'Enter an email address.' },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    await expect(createApiClient(origin).post('/api/v1/auth/register', {})).rejects.toMatchObject({
      details: [
        boundaryDetail,
        unicodeBoundaryDetail,
        { field: 'email', reason: 'Enter an email address.' },
      ],
    });
  });

  it('retains at most 50 validation details and discards a response exceeding that client bound', async () => {
    const details = Array.from({ length: 50 }, (_, index) => ({
      field: `items[${index}].name`,
      reason: 'Enter a name.',
    }));
    server.use(
      http.post(`${origin}/api/v1/auth/register`, () =>
        HttpResponse.json({ errorCode: 'VALIDATION_ERROR', details }, { status: 422 }),
      ),
    );
    await expect(createApiClient(origin).post('/api/v1/auth/register', {})).rejects.toMatchObject({
      details,
    });
    server.use(
      http.post(`${origin}/api/v1/auth/register`, () =>
        HttpResponse.json(
          { errorCode: 'VALIDATION_ERROR', details: [...details, details[0]] },
          { status: 422 },
        ),
      ),
    );
    await expect(createApiClient(origin).post('/api/v1/auth/register', {})).rejects.toMatchObject({
      details: [],
    });
  });

  it.each([undefined, null, {}, 'invalid'])(
    'ignores a missing or malformed detail list: %s',
    async (details) => {
      server.use(
        http.post(`${origin}/api/v1/auth/register`, () =>
          HttpResponse.json({ errorCode: 'VALIDATION_ERROR', details }, { status: 422 }),
        ),
      );
      await expect(createApiClient(origin).post('/api/v1/auth/register', {})).rejects.toMatchObject(
        {
          details: [],
        },
      );
    },
  );

  it.each([
    [400, 'VALIDATION_ERROR'],
    [422, 'ACCESS_DENIED'],
    [403, 'ACCESS_DENIED'],
    [500, 'VALIDATION_ERROR'],
  ])(
    'does not retain field details for a non-validation error: %s %s',
    async (status, errorCode) => {
      server.use(
        http.post(`${origin}/api/v1/auth/register`, () =>
          HttpResponse.json(
            {
              errorCode,
              details: [{ field: 'email', reason: 'Enter an email address.' }],
            },
            { status: Number(status) },
          ),
        ),
      );
      await expect(createApiClient(origin).post('/api/v1/auth/register', {})).rejects.toMatchObject(
        {
          details: [],
        },
      );
      expect(new ApiError('NETWORK_ERROR').details).toEqual([]);
    },
  );

  it('sanitizes malformed server errors and correlation values', async () => {
    server.use(
      http.get(`${origin}/api/v1/research-domains`, () =>
        HttpResponse.json(
          {
            errorCode: 'raw stack trace',
            correlationId: '<script>secret</script>',
          },
          { status: 500 },
        ),
      ),
    );
    await expect(createApiClient(origin).get('/api/v1/research-domains')).rejects.toMatchObject({
      code: 'REQUEST_FAILED',
      status: 500,
      correlationId: undefined,
    });
    server.use(
      http.get(
        `${origin}/api/v1/research-domains`,
        () => new HttpResponse('provider stack trace', { status: 502 }),
      ),
    );
    await expect(createApiClient(origin).get('/api/v1/research-domains')).rejects.toMatchObject({
      code: 'REQUEST_FAILED',
      status: 502,
    });
  });

  it('normalizes network failures and unexpected adapter failures', async () => {
    server.use(http.get(`${origin}/api/v1/research-domains`, () => HttpResponse.error()));
    await expect(createApiClient(origin).get('/api/v1/research-domains')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
    await expect(
      createApiClient(origin).get('/api/v1/research-domains', {
        adapter: () => Promise.reject(new Error('provider detail secret')),
      }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});
