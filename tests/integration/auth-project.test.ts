import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { authApi } from '@/features/auth';
import { projectApi } from '@/features/project/api';
import { api, session } from '@/shared/api/client';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { demoUsers, domain, fixtureId } from '@/mocks/fixtures';

const origin = 'http://localhost:8080';
const credential = 'synthetic-google-credential-0';
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());

describe('F24 ownership transfer HTTP boundary', () => {
  it('returns the accepted server result without inferring old-owner roles or changing the session', async () => {
    const token = session.get();
    const result = {
      id: fixtureId(98),
      projectId: fixtureId(10),
      currentOwnerMemberId: fixtureId(90),
      targetMemberId: fixtureId(91),
      status: 'ACCEPTED',
      createdAt: '2026-11-12T00:00:00Z',
      acceptedAt: '2026-11-12T00:01:00Z',
    };
    server.use(
      http.post(`${origin}/api/v1/ownership-transfers/${result.id}/accept`, () =>
        HttpResponse.json({ code: 200, message: 'Success', data: result }),
      ),
    );
    expect(await projectApi.acceptTransfer(result.id)).toEqual(result);
    expect(session.get()).toBe(token);
  });
  it('keeps a rejected transfer acceptance in the current session without changing Project state', async () => {
    const token = session.get();
    const projects = structuredClone(mockState.projects);
    let authenticated = false;
    server.use(
      http.post(`${origin}/api/v1/ownership-transfers/:transferId/accept`, ({ request }) => {
        authenticated = request.headers.get('Authorization') === `Bearer ${token}`;
        return HttpResponse.json({ errorCode: 'ACCESS_DENIED' }, { status: 403 });
      }),
    );
    await expect(projectApi.acceptTransfer(fixtureId(98))).rejects.toMatchObject({ status: 403 });
    expect(authenticated).toBe(true);
    expect(session.get()).toBe(token);
    expect(mockState.projects).toEqual(projects);
  });
});

describe('F01 session identity during session exchange', () => {
  it.each([
    ['login', null],
    ['login', 'synthetic-new-session'],
    ['google', null],
    ['google', 'synthetic-new-session'],
    ['restore', null],
    ['restore', 'synthetic-new-session'],
  ] as const)('rejects late %s after the session changes to %s', async (method, nextToken) => {
    let started!: () => void;
    let release!: () => void;
    const received = new Promise<void>((resolve) => {
      started = resolve;
    });
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(
        `${origin}/api/v1/auth/${method === 'restore' ? 'token/refresh' : method}`,
        async () => {
          started();
          await pending;
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: {
              accessToken: 'synthetic-obsolete-session',
              user: demoUsers[0],
              tokenType: 'Bearer',
              expiresInSeconds: 900,
              refreshExpiresAt: new Date(Date.now() + 60000).toISOString(),
            },
          });
        },
      ),
    );
    const response = (
      method === 'login'
        ? authApi.login({ email: demoUsers[0].email, password: 'Research123!' })
        : method === 'google'
          ? authApi.google(credential)
          : authApi.restore()
    ).catch((error: unknown) => error);
    await received;
    session.set(nextToken);
    release();
    expect(await response).toMatchObject({ code: 'SESSION_CHANGED', status: 401 });
    expect(session.get()).toBe(nextToken);
  });
  it('shares a bootstrap refresh and releases it for a later restoration', async () => {
    let requests = 0;
    server.use(
      http.post(`${origin}/api/v1/auth/token/refresh`, async ({ request }) => {
        requests++;
        expect(request.headers.has('authorization')).toBe(false);
        expect(await request.text()).toBe('');
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: {
            accessToken: 'synthetic-restored-session',
            user: demoUsers[0],
            tokenType: 'Bearer',
            expiresInSeconds: 900,
            refreshExpiresAt: '2026-12-01T00:00:00Z',
          },
        });
      }),
    );
    session.set(null);
    expect(await Promise.all([authApi.restore(), authApi.restore()])).toMatchObject([
      { user: demoUsers[0] },
      { user: demoUsers[0] },
    ]);
    expect(requests).toBe(1);
    expect(session.get()).toBe('synthetic-restored-session');
    expect(await authApi.restore()).toMatchObject({ user: demoUsers[0] });
    expect(requests).toBe(2);
  });
  it('allows a new bootstrap attempt after a failed refresh', async () => {
    server.use(
      http.post(`${origin}/api/v1/auth/token/refresh`, () =>
        HttpResponse.json({ errorCode: 'AUTHENTICATION_REQUIRED' }, { status: 401 }),
      ),
    );
    await expect(authApi.restore()).rejects.toMatchObject({ status: 401 });
    server.resetHandlers();
    expect(await authApi.restore()).toMatchObject({ user: demoUsers[0] });
  });
  it.each([401, 500])('identifies a stale failed bootstrap response (%s)', async (status) => {
    let started!: () => void;
    let release!: () => void;
    const received = new Promise<void>((resolve) => {
      started = resolve;
    });
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(`${origin}/api/v1/auth/token/refresh`, async () => {
        started();
        await pending;
        return HttpResponse.json({ errorCode: 'REQUEST_FAILED' }, { status });
      }),
    );
    const response = authApi.restore().catch((error: unknown) => error);
    await received;
    session.set('synthetic-new-session');
    release();
    expect(await response).toMatchObject({ code: 'SESSION_CHANGED', status: 401 });
    expect(session.get()).toBe('synthetic-new-session');
  });
});

describe('F01 / WF01 guided Google linking', () => {
  it('links idempotently with Bearer auth and a User response, preserving session and memberships', async () => {
    const token = session.get();
    const memberships = structuredClone(mockState.projects);
    expect(await authApi.linkGoogle(credential)).toEqual(demoUsers[0]);
    expect(await authApi.linkGoogle(credential)).toEqual(demoUsers[0]);
    expect(session.get()).toBe(token);
    expect(mockState.projects).toEqual(memberships);
    expect(mockState.googleLinks.size).toBe(1);
    await authApi.logout(false);
    expect(await authApi.google(credential)).toEqual(demoUsers[0]);
  });
  it('does not automatically link matching email during anonymous sign-in', async () => {
    session.set(null);
    await expect(authApi.google(credential)).rejects.toMatchObject({ status: 409 });
    expect(mockState.googleLinks.size).toBe(0);
    await expect(authApi.linkGoogle(credential)).rejects.toMatchObject({ status: 401 });
  });
  it('rejects a mismatched email or a subject already belonging to another account', async () => {
    await expect(authApi.linkGoogle('synthetic-google-credential-1')).rejects.toMatchObject({
      status: 403,
    });
    mockState.googleLinks.set('synthetic-subject-0', demoUsers[1].id);
    await expect(authApi.linkGoogle(credential)).rejects.toMatchObject({ status: 409 });
    expect(mockState.googleLinks.get('synthetic-subject-0')).toBe(demoUsers[1].id);
  });
  it('refreshes an expired app token once for linking and retries with the rotated Bearer', async () => {
    const bearers: (string | null)[] = [];
    let refreshes = 0;
    session.set('synthetic-expired');
    server.use(
      http.post(`${origin}/api/v1/auth/google/link`, async ({ request }) => {
        bearers.push(request.headers.get('authorization'));
        expect(await request.json()).toEqual({ idToken: credential });
        return bearers.length === 1
          ? HttpResponse.json({ errorCode: 'AUTHENTICATION_REQUIRED' }, { status: 401 })
          : HttpResponse.json({ code: 200, message: 'Success', data: demoUsers[0] });
      }),
      http.post(`${origin}/api/v1/auth/token/refresh`, () => {
        refreshes++;
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: { accessToken: 'synthetic-rotated' },
        });
      }),
    );
    expect(await authApi.linkGoogle(credential)).toEqual(demoUsers[0]);
    expect(bearers).toEqual(['Bearer synthetic-expired', 'Bearer synthetic-rotated']);
    expect(refreshes).toBe(1);
    expect(session.get()).toBe('synthetic-rotated');
  });
  it.each([false, true])(
    'preserves the app session when Google rejects a link credential (expired app token: %s)',
    async (expired) => {
      const originalToken = session.get();
      let links = 0;
      let refreshes = 0;
      server.use(
        http.post(`${origin}/api/v1/auth/google/link`, () => {
          links++;
          return HttpResponse.json(
            {
              errorCode: expired && links === 1 ? 'AUTHENTICATION_REQUIRED' : 'INVALID_CREDENTIALS',
            },
            { status: 401 },
          );
        }),
        http.post(`${origin}/api/v1/auth/token/refresh`, () => {
          refreshes++;
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: { accessToken: 'synthetic-rotated' },
          });
        }),
      );
      await expect(authApi.linkGoogle(credential)).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
        status: 401,
      });
      expect(links).toBe(expired ? 2 : 1);
      expect(refreshes).toBe(expired ? 1 : 0);
      expect(session.get()).toBe(expired ? 'synthetic-rotated' : originalToken);
      expect(mockState.googleLinks.size).toBe(0);
    },
  );
  it('rejects a late link response after the account changes', async () => {
    let started!: () => void;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const received = new Promise<void>((resolve) => {
      started = resolve;
    });
    server.use(
      http.post(`${origin}/api/v1/auth/google/link`, async () => {
        started();
        await pending;
        return HttpResponse.json({ code: 200, message: 'Success', data: demoUsers[0] });
      }),
    );
    const result = authApi.linkGoogle(credential).catch((error: unknown) => error);
    await received;
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    const nextToken = session.get();
    release();
    expect(await result).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(session.get()).toBe(nextToken);
  });
});

describe('F10 / WF04 Project lifecycle', () => {
  it('activates a private Draft with an active domain, without papers or extra members', async () => {
    const project = await projectApi.create(
      { name: 'A new research project', researchDomainId: domain.id },
      crypto.randomUUID(),
    );
    expect(project.status).toBe('DRAFT');
    expect((await projectApi.members(project.id)).items).toHaveLength(1);
    const active = await projectApi.lifecycle(project.id, 'activate');
    expect(active?.status).toBe('ACTIVE');
    expect(active?.researchDomainId).toBe(domain.id);
    await expect(
      projectApi.update(project.id, { researchDomainId: fixtureId(999) }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(projectApi.lifecycle(project.id, 'activate')).rejects.toMatchObject({
      status: 409,
    });
  });
  it.each(['missing-domain', 'inactive-domain', 'invalid-name'] as const)(
    'preserves Draft when activation readiness fails: %s',
    async (reason) => {
      const record = mockState.projects[1];
      record.project.researchDomainId = reason === 'missing-domain' ? undefined : domain.id;
      if (reason === 'inactive-domain') mockState.domains[0].status = 'INACTIVE';
      if (reason === 'invalid-name') record.project.name = ' ';
      await expect(projectApi.lifecycle(record.project.id, 'activate')).rejects.toMatchObject({
        status: 409,
      });
      expect(record.project.status).toBe('DRAFT');
    },
  );
  it.each(['DRAFT', 'ACTIVE', 'ARCHIVED'] as const)(
    'restores the recorded %s state and removes deletion metadata',
    async (state) => {
      const record = mockState.projects.find((item) => item.project.status === state)!;
      await projectApi.lifecycle(record.project.id, 'recycle');
      const recycled = await projectApi.get(record.project.id);
      expect(recycled.status).toBe('RECYCLE_BIN');
      expect(recycled).not.toHaveProperty('preDeleteStatus');
      if (state !== 'ACTIVE') mockState.domains[0].status = 'INACTIVE';
      const restored = await projectApi.lifecycle(record.project.id, 'restore');
      expect(restored?.status).toBe(state);
      expect(restored?.deletedAt).toBeUndefined();
      expect(restored?.purgeAfter).toBeUndefined();
    },
  );
  it('preserves recycled state on expired retention or an inactive Active domain, and allows retry', async () => {
    const record = mockState.projects[0];
    await projectApi.lifecycle(record.project.id, 'recycle');
    record.project.purgeAfter = new Date(Date.now() - 1).toISOString();
    await expect(projectApi.lifecycle(record.project.id, 'restore')).rejects.toMatchObject({
      status: 409,
    });
    record.project.purgeAfter = new Date(Date.now() + 60000).toISOString();
    mockState.domains[0].status = 'INACTIVE';
    await expect(projectApi.lifecycle(record.project.id, 'restore')).rejects.toMatchObject({
      status: 409,
    });
    expect(record.project.status).toBe('RECYCLE_BIN');
    mockState.domains[0].status = 'ACTIVE';
    expect((await projectApi.lifecycle(record.project.id, 'restore'))?.status).toBe('ACTIVE');
  });
  it('returns the declared empty envelope when recycling a Project', async () => {
    const response = await api.delete(`/api/v1/projects/${fixtureId(10)}`);
    expect(response.status).toBe(200);
    expect(response.data).toEqual({ code: 200, message: 'Success' });
    expect((await projectApi.get(fixtureId(10))).status).toBe('RECYCLE_BIN');
  });
  it('keeps a single winner when restore requests race and rejects Purged restoration', async () => {
    const record = mockState.projects[0];
    await projectApi.lifecycle(record.project.id, 'recycle');
    const results = await Promise.allSettled([
      projectApi.lifecycle(record.project.id, 'restore'),
      projectApi.lifecycle(record.project.id, 'restore'),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { status: 409 },
    });
    expect(record.project.status).toBe('ACTIVE');
    record.project.status = 'PURGED';
    await expect(projectApi.lifecycle(record.project.id, 'restore')).rejects.toMatchObject({
      status: 409,
    });
  });
  it('denies lifecycle changes to a member and to an Owner without the effective permission', async () => {
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    await expect(projectApi.lifecycle(fixtureId(10), 'archive')).rejects.toMatchObject({
      status: 403,
    });
    await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
    mockState.projects[0].members[0].effectivePermissions = [];
    await expect(projectApi.lifecycle(fixtureId(10), 'archive')).rejects.toMatchObject({
      status: 403,
    });
    expect(mockState.projects[0].project.status).toBe('ACTIVE');
    await expect(api.get(`/api/v1/projects/${fixtureId(10)}/activate`)).rejects.toMatchObject({
      status: 404,
    });
  });
});
