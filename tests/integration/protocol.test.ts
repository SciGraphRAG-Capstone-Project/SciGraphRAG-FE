import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { resetMockState, mockState } from '@/mocks/state';
import { demoUsers, fixtureId, permissionCatalog } from '@/mocks/fixtures';
import { api, createApiClient, session } from '@/shared/api/client';
import { authApi } from '@/features/auth/api';
import { projectApi } from '@/features/project/api';
import { paperApi } from '@/features/paper/api';
import { jobApi } from '@/features/job/api';
import { graphApi } from '@/features/graph/api';
import { curationApi } from '@/features/curation/api';
import { findingApi } from '@/features/findings/api';
import { adminApi } from '@/features/admin/api';
import { can, canResearch, writable, permissionCodes } from '@/entities/project/types';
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
const id = fixtureId(10);
const key = () => crypto.randomUUID();
describe('Gateway client session behavior', () => {
  it('logs out the current device using its cookie without an expired Bearer token', async () => {
    let refreshes = 0;
    session.set('expired');
    server.use(
      http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
        refreshes++;
        return HttpResponse.json({ errorCode: 'UNEXPECTED_REFRESH' }, { status: 401 });
      }),
      http.post('http://localhost:8080/api/v1/auth/logout', ({ request }) => {
        expect(request.headers.has('authorization')).toBe(false);
        expect(session.get()).toBe('expired');
        return HttpResponse.json({ code: 200, message: 'Success', data: null });
      }),
    );
    await authApi.logout(false);
    expect(refreshes).toBe(0);
    expect(session.get()).toBeNull();
  });
  it('does not clear a newer account when a cookie logout response arrives late', async () => {
    let finish!: () => void;
    let started!: () => void;
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    server.use(
      http.post('http://localhost:8080/api/v1/auth/logout', async () => {
        await new Promise<void>((resolve) => {
          finish = resolve;
          started();
        });
        return HttpResponse.json({ code: 200, message: 'Success', data: null });
      }),
    );
    const logout = authApi.logout(false);
    const rejected = expect(logout).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    await entered;
    session.set('new-account');
    finish();
    await rejected;
    expect(session.get()).toBe('new-account');
  });
  it('refreshes an expired access token once before revoking all sessions', async () => {
    let refreshes = 0;
    const authorizations: (string | null)[] = [];
    session.set('expired');
    server.use(
      http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
        refreshes++;
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: { accessToken: 'rotated' },
        });
      }),
      http.post('http://localhost:8080/api/v1/auth/logout-all', ({ request }) => {
        const authorization = request.headers.get('authorization');
        authorizations.push(authorization);
        if (authorization !== 'Bearer rotated')
          return HttpResponse.json({ errorCode: 'TOKEN_EXPIRED' }, { status: 401 });
        expect(session.get()).toBe('rotated');
        return HttpResponse.json({ code: 200, message: 'Success', data: null });
      }),
    );
    await authApi.logout(true);
    expect(refreshes).toBe(1);
    expect(authorizations).toEqual(['Bearer expired', 'Bearer rotated']);
    expect(session.get()).toBeNull();
  });
  it('bounds logout-all recovery and preserves the session on a server failure', async () => {
    let refreshes = 0;
    let attempts = 0;
    server.use(
      http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
        refreshes++;
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: { accessToken: 'rotated' },
        });
      }),
      http.post('http://localhost:8080/api/v1/auth/logout-all', () => {
        attempts++;
        return HttpResponse.json({ errorCode: 'TOKEN_REVOKED' }, { status: 401 });
      }),
    );
    await expect(authApi.logout(true)).rejects.toMatchObject({ status: 401 });
    expect(refreshes).toBe(1);
    expect(attempts).toBe(2);
    expect(session.get()).toBeNull();

    session.set('active');
    server.use(
      http.post('http://localhost:8080/api/v1/auth/logout-all', () =>
        HttpResponse.json({ errorCode: 'INTERNAL_ERROR' }, { status: 500 }),
      ),
    );
    await expect(authApi.logout(true)).rejects.toMatchObject({ status: 500 });
    expect(session.get()).toBe('active');
    expect(refreshes).toBe(1);
  });
  it('attaches only the trusted in-memory token and coordinates concurrent 401 recovery', async () => {
    let refreshes = 0;
    let protectedCalls = 0;
    session.set('expired');
    server.use(
      http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
        refreshes++;
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: { accessToken: 'new-session' },
        });
      }),
      http.get('http://localhost:8080/api/v1/users/me', ({ request }) => {
        protectedCalls++;
        return request.headers.get('authorization') === 'Bearer new-session'
          ? HttpResponse.json({ code: 200, message: 'Success', data: demoUsers[0] })
          : HttpResponse.json({ errorCode: 'TOKEN_EXPIRED' }, { status: 401 });
      }),
    );
    const client = createApiClient('http://localhost:8080');
    await Promise.all([client.get('/api/v1/users/me'), client.get('/api/v1/users/me')]);
    expect(refreshes).toBe(1);
    expect(protectedCalls).toBe(4);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('clears memory when refresh fails and never recursively refreshes', async () => {
    let count = 0;
    server.use(
      http.get('http://localhost:8080/api/v1/users/me', () =>
        HttpResponse.json({ errorCode: 'TOKEN_EXPIRED' }, { status: 401 }),
      ),
      http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
        count++;
        return HttpResponse.json({ errorCode: 'TOKEN_REVOKED' }, { status: 401 });
      }),
    );
    await expect(api.get('/api/v1/users/me')).rejects.toMatchObject({ status: 401 });
    expect(count).toBe(1);
    expect(session.get()).toBeNull();
  });
  it('retries a protected request at most once', async () => {
    let count = 0;
    server.use(
      http.get('http://localhost:8080/api/v1/users/me', () => {
        count++;
        return HttpResponse.json({ errorCode: 'TOKEN_REVOKED' }, { status: 401 });
      }),
    );
    await expect(api.get('/api/v1/users/me')).rejects.toMatchObject({ status: 401 });
    expect(count).toBe(2);
    expect(session.get()).toBeNull();
  });
  it.each([null, 'another-account-token'])(
    'ignores a late refresh after session changes to %s',
    async (nextToken) => {
      let release!: () => void;
      let started!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      const refreshing = new Promise<void>((resolve) => {
        started = resolve;
      });
      server.use(
        http.get('http://localhost:8080/api/v1/users/me', () =>
          HttpResponse.json({ errorCode: 'TOKEN_EXPIRED' }, { status: 401 }),
        ),
        http.post('http://localhost:8080/api/v1/auth/token/refresh', async () => {
          started();
          await pending;
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: { accessToken: 'obsolete-token' },
          });
        }),
      );
      const request = api.get('/api/v1/users/me');
      const rejected = expect(request).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      await refreshing;
      session.set(nextToken);
      release();
      await rejected;
      expect(session.get()).toBe(nextToken);
    },
  );
  it.each([200, 401])(
    'discards an old account response (%i) after a new sign-in without retrying it',
    async (status) => {
      let release!: () => void;
      let started!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      const requested = new Promise<void>((resolve) => {
        started = resolve;
      });
      let refreshes = 0;
      server.use(
        http.get('http://localhost:8080/api/v1/users/me', async () => {
          started();
          await pending;
          return HttpResponse.json({ errorCode: 'TOKEN_EXPIRED', data: demoUsers[0] }, { status });
        }),
        http.post('http://localhost:8080/api/v1/auth/token/refresh', () => {
          refreshes++;
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: { accessToken: 'wrong-retry' },
          });
        }),
      );
      const request = expect(api.get('/api/v1/users/me')).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await requested;
      session.set('newly-signed-in-account');
      release();
      await request;
      expect(refreshes).toBe(0);
      expect(session.get()).toBe('newly-signed-in-account');
    },
  );
});
describe('Contract-shaped Project and membership transport', () => {
  it('creates a private Draft without Domain or Topic Profile and deduplicates an uncertain retry', async () => {
    const command = key();
    const first = await projectApi.create({ name: 'New research' }, command);
    const retry = await projectApi.create({ name: 'New research' }, command);
    expect(first.id).toBe(retry.id);
    expect(first.status).toBe('DRAFT');
    expect(first.currentMembership.role).toBe('OWNER');
    expect(first.researchDomainId).toBeUndefined();
    await expect(projectApi.create({ name: 'Changed payload' }, command)).rejects.toMatchObject({
      code: 'IDEMPOTENCY_CONFLICT',
    });
  });
  it('uses exact role defaults and protected catalog boundaries', async () => {
    expect(permissionCodes).toHaveLength(22);
    expect(permissionCodes).toContain('GRAPH_HIDDEN_PATH_DISCOVER');
    expect(permissionCatalog.filter((item) => item.protected)).toHaveLength(7);
    const catalog = await projectApi.permissions(id);
    expect(catalog.find((item) => item.code === 'PAPER_CONTENT_DOWNLOAD')).toMatchObject({
      protected: true,
      customizable: false,
      roleDefaults: { OWNER: 'ALLOW', RESEARCHER: 'ALLOW', CURATOR: 'ALLOW' },
    });
    await expect(
      projectApi.overrides(id, fixtureId(103), [
        { permissionCode: 'PAPER_CONTENT_DOWNLOAD', effect: 'DENY', reason: 'Not customizable' },
      ]),
    ).rejects.toMatchObject({ code: 'PROTECTED_PERMISSION' });
    expect(catalog.find((item) => item.code === 'GRAPH_BUILD_INITIATE')?.roleDefaults).toEqual({
      OWNER: 'ALLOW',
      RESEARCHER: 'DENY',
      CURATOR: 'DENY',
    });
    await expect(
      projectApi.overrides(id, fixtureId(102), [
        { permissionCode: 'GRAPH_BUILD_INITIATE', effect: 'ALLOW', reason: 'Invalid escalation' },
      ]),
    ).rejects.toMatchObject({ code: 'PROTECTED_PERMISSION' });
    await projectApi.overrides(id, fixtureId(102), [
      { permissionCode: 'GRAPH_QA', effect: 'DENY', reason: 'Research access removed' },
    ]);
    expect(
      (await projectApi.members(id)).items.find((item) => item.id === fixtureId(102))
        ?.effectivePermissions,
    ).not.toContain('GRAPH_QA');
  });
  it('keeps Admin separate from private Project authority', async () => {
    await authApi.login({ email: demoUsers[3].email, password: 'Research123!' });
    expect((await projectApi.list()).items).toHaveLength(0);
    await expect(projectApi.get(id)).rejects.toMatchObject({ status: 404 });
    expect((await adminApi.users()).items.length).toBeGreaterThan(0);
  });
  it('supports metadata, lifecycle and safe deletion', async () => {
    await projectApi.update(id, { name: 'Renamed research' });
    expect((await projectApi.get(id)).name).toBe('Renamed research');
    await projectApi.lifecycle(id, 'archive');
    expect((await projectApi.get(id)).status).toBe('ARCHIVED');
    await expect(projectApi.update(id, { name: 'Forbidden edit' })).rejects.toMatchObject({
      status: 403,
    });
    await projectApi.lifecycle(id, 'unarchive');
    await projectApi.lifecycle(id, 'recycle');
    expect((await projectApi.get(id)).purgeAfter).toBeDefined();
    await projectApi.lifecycle(id, 'permanent-delete');
    await expect(projectApi.get(id)).rejects.toMatchObject({ status: 404 });
  });
  it('invites with the declared role only, exposes seven-day expiry and revokes', async () => {
    const invite = await projectApi.invite(
      id,
      { email: 'new@example.test', role: 'CURATOR' },
      key(),
    );
    expect(Date.parse(invite.expiresAt) - Date.parse(invite.createdAt)).toBe(7 * 86400000);
    expect((await projectApi.invitations(id)).items).toHaveLength(1);
    await projectApi.revoke(id, invite.id);
    expect((await projectApi.invitations(id)).items[0].status).toBe('REVOKED');
  });
  it('removes/leaves membership and immediately denies further Project reads in fixtures', async () => {
    await projectApi.role(id, fixtureId(102), 'CURATOR');
    await projectApi.remove(id, fixtureId(103));
    await authApi.login({ email: demoUsers[2].email, password: 'Research123!' });
    await expect(projectApi.get(id)).rejects.toMatchObject({ status: 404 });
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    await projectApi.leave(id);
    await expect(projectApi.get(id)).rejects.toMatchObject({ status: 404 });
  });
});
describe('Paper, job and scientific result transport', () => {
  it.each([
    { query: 'graph', sources: ['OPENALEX'] },
    { query: 'graph', sources: ['SEMANTIC_SCHOLAR', 'SEMANTIC_SCHOLAR'] },
    { query: 'graph', yearFrom: 2027, yearTo: 2020 },
    { query: 'graph', yearFrom: 2020.5 },
    { query: 'graph', yearTo: 3001 },
    { query: 'x' },
    { query: ' '.repeat(2) },
  ])('rejects search inputs outside the current provider contract: %j', async (input) => {
    await expect(api.post(`/api/v1/projects/${id}/paper-searches`, input)).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  });
  it('rejects the removed Paper URL method for single and batch ingestion', async () => {
    const input = { method: 'PAPER_URL', reference: 'https://example.test/paper.pdf' };
    for (const [path, body] of [
      ['papers/import', input],
      ['paper-ingestion-batches', { items: [input] }],
    ] as const) {
      await expect(
        api.post(`/api/v1/projects/${id}/${path}`, body, {
          headers: { 'Idempotency-Key': key() },
        }),
      ).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    }
  });
  it('keeps candidate search separate from ingestion and records source provenance', async () => {
    const before = (await paperApi.list(id)).page.totalElements;
    const candidates = await paperApi.search(id, {
      query: 'scientific methods',
      yearFrom: 2020,
      yearTo: 2026,
      sources: ['SEMANTIC_SCHOLAR'],
    });
    expect(candidates[0].fullTextAvailability).toBe('AVAILABLE');
    expect(candidates[0].source).toBe('SEMANTIC_SCHOLAR');
    expect((await paperApi.list(id)).page.totalElements).toBe(before);
    const accepted = await paperApi.ingest(
      id,
      { method: 'DOI', reference: '10.1234/example' },
      key(),
    );
    expect(accepted.ingestionRunId).toBeTruthy();
    const imported = await paperApi.list(id, 0, {
      source: 'SEMANTIC_SCHOLAR',
      hasWarning: false,
      status: 'READY',
      sortBy: 'TITLE',
      sortDirection: 'ASC',
    });
    const importedSource = imported.items.find(
      (item) => item.provenance.ingestionRunId === accepted.ingestionRunId,
    );
    expect(importedSource?.paper.sourceType).toBe('SEMANTIC_SCHOLAR');
    expect(importedSource?.provenance.ingestionMethod).toBe('DOI');
    const paper = await paperApi.detail(id, fixtureId(31));
    expect(paper).toMatchObject({ id: fixtureId(31), title: 'Synthetic scientific source 1' });
    expect(paper).not.toHaveProperty('paper');
    const source = await paperApi.libraryEntry(id, paper);
    expect(source?.provenance.accessLevel).toBe('DOWNLOAD_ALLOWED');
    expect(source?.provenance.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect((await paperApi.versions(id, paper.id))[0].status).toBe('READY');
    await paperApi.reprocess(id, paper.id, key());
  });
  it('keeps bulk limits, one active batch, independent outcomes and partial cancellation', async () => {
    await expect(paperApi.startBatch(id, [], key())).rejects.toMatchObject({ status: 422 });
    await expect(
      paperApi.startBatch(
        id,
        Array.from({ length: 101 }, () => ({ method: 'DOI', reference: '10.example' })),
        key(),
      ),
    ).rejects.toMatchObject({ status: 422 });
    const batch = await paperApi.startBatch(
      id,
      Array.from({ length: 8 }, (_, index) => ({
        method: 'DOI',
        reference: index === 0 ? 'unavailable' : `10.example/${index}`,
      })),
      key(),
    );
    await expect(
      paperApi.startBatch(id, [{ method: 'DOI', reference: 'other' }], key()),
    ).rejects.toMatchObject({ status: 409 });
    const running = await paperApi.batch(id, batch.batchId);
    expect(running.completedItems).toBe(4);
    expect(running.items[0].status).toBe('FAILED');
    expect((await paperApi.cancel(id, batch.batchId)).status).toBe('CANCEL_REQUESTED');
    expect((await paperApi.batch(id, batch.batchId)).status).toBe('PARTIALLY_CANCELLED');
  });
  it('uses a separate cancellation outcome for untouched batches', async () => {
    const batch = await paperApi.startBatch(
      id,
      [{ method: 'ARXIV_ID', reference: '2601.12345' }],
      key(),
    );
    await paperApi.cancel(id, batch.batchId);
    expect((await paperApi.batch(id, batch.batchId)).status).toBe('CANCELLED');
  });
  it('requires content rights as well as member permission, and unlink preserves builds', async () => {
    expect(
      mockState.papers
        .filter((item) => item.paper.sourceType === 'UPLOAD')
        .every((item) => item.provenance.accessLevel === 'DOWNLOAD_ALLOWED'),
    ).toBe(true);
    const denied = paperApi.content(id, fixtureId(33), false);
    await expect(denied).rejects.toMatchObject({ status: 403 });
    await expect(paperApi.content(id, fixtureId(32), true)).rejects.toMatchObject({ status: 403 });
    expect((await paperApi.content(id, fixtureId(31), true)).type).toContain('application/pdf');
    await authApi.login({ email: demoUsers[2].email, password: 'Research123!' });
    expect((await paperApi.content(id, fixtureId(31), true)).type).toContain('application/pdf');
    await expect(paperApi.content(id, fixtureId(32), true)).rejects.toMatchObject({ status: 403 });
    await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
    await paperApi.unlink(id, fixtureId(31));
    await expect(paperApi.detail(id, fixtureId(31))).rejects.toMatchObject({ status: 404 });
    expect((await jobApi.builds(id)).items[0].paperIds).toContain(fixtureId(31));
  });
  it('allows only OWNER initiation and auto-activates successful candidates', async () => {
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    await expect(
      jobApi.start(id, { paperIds: [fixtureId(31)], buildMode: 'BUILD' }, key()),
    ).rejects.toMatchObject({ status: 403 });
    await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
    const result = await jobApi.start(
      id,
      { paperIds: [fixtureId(31)], buildMode: 'REBUILD' },
      key(),
    );
    expect(result.graphBuild.status).toBe('QUEUED');
    expect((await jobApi.build(id, fixtureId(70))).active).toBe(true);
    for (let index = 0; index < 3; index++) await jobApi.build(id, result.graphBuild.id);
    expect((await jobApi.build(id, result.graphBuild.id)).status).toBe('ACTIVE');
    expect((await jobApi.jobs(id)).items[0].jobType).toBe('FULL_GRAPH_BUILD');
  });
  it('rejects a successful binary response that is not a PDF', async () => {
    server.use(
      http.get(
        `http://localhost:8080/api/v1/projects/${id}/papers/:paperId/content/preview`,
        () =>
          new HttpResponse('<html>upstream error</html>', {
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    );
    await expect(paperApi.content(id, fixtureId(31), false)).rejects.toMatchObject({
      code: 'INVALID_CONTENT_RESPONSE',
      status: 502,
    });
  });
  it('applies structural curation only to existing graph targets', async () => {
    const apply = (
      actionType: 'MERGE_EXISTING_ENTITIES' | 'DELETE_EXISTING_ENTITY' | 'DELETE_EXISTING_RELATION',
      targetId: string,
      mergeTargetEntityId?: string,
    ) =>
      curationApi.apply(
        id,
        { actionType, targetId, mergeTargetEntityId, reason: 'Verified source correction' },
        key(),
      );
    expect((await apply('MERGE_EXISTING_ENTITIES', fixtureId(80), fixtureId(83))).status).toBe(
      'APPLIED',
    );
    const merged = await graphApi.query(id, {
      queryType: 'NEIGHBORHOOD',
      entityIds: [fixtureId(83)],
    });
    expect(merged.nodes.some((node) => node.id === fixtureId(83))).toBe(true);
    expect(merged.nodes.some((node) => node.id === fixtureId(80))).toBe(false);
    expect(
      merged.edges.every(
        (edge) => edge.sourceId !== fixtureId(80) && edge.targetId !== fixtureId(80),
      ),
    ).toBe(true);
    expect((await apply('DELETE_EXISTING_RELATION', fixtureId(90))).status).toBe('APPLIED');
    expect(
      (
        await graphApi.query(id, { queryType: 'NEIGHBORHOOD', entityIds: [fixtureId(83)] })
      ).edges.some((edge) => edge.id === fixtureId(90)),
    ).toBe(false);
    expect((await apply('DELETE_EXISTING_ENTITY', fixtureId(82))).status).toBe('APPLIED');
    expect(
      (
        await graphApi.query(id, { queryType: 'NEIGHBORHOOD', entityIds: [fixtureId(83)] })
      ).nodes.some((node) => node.id === fixtureId(82)),
    ).toBe(false);
  });
  it('reads graph/evidence, insufficient evidence and score-first continuation from the API', async () => {
    const graph = await graphApi.query(id, {
      queryType: 'NEIGHBORHOOD',
      entityIds: [fixtureId(81)],
    });
    expect(graph.edges.some((edge) => edge.status === 'NEEDS_REVIEW')).toBe(true);
    expect((await graphApi.evidence(id, 'entities', fixtureId(80))).evidence[0].text).toContain(
      'Synthetic evidence',
    );
    expect((await graphApi.qa(id, 'unknown evidence', key())).outcome).toBe(
      'INSUFFICIENT_EVIDENCE',
    );
    expect(
      (await graphApi.qa(id, 'What supports observation B?', key())).citations[0].paperId,
    ).toBe(fixtureId(31));
    const input = { sourceEntityId: fixtureId(80), targetEntityId: fixtureId(82), maxHops: 3 };
    const result = await graphApi.paths(id, input, key());
    expect(result.paths[0].hops).toHaveLength(2);
    expect(result.hasMore).toBe(true);
    expect((await graphApi.paths(id, { ...input, cursor: result.nextCursor }, key())).hasMore).toBe(
      false,
    );
  });
  it('applies the exact assertion actions and preserves historical Finding snapshots', async () => {
    const before = await findingApi.get(id, fixtureId(130));
    expect((await findingApi.list(id)).items).toHaveLength(3);
    const review = await curationApi.list(id, 'NEEDS_REVIEW', '', 0);
    const target = review.items[0].assertionId;
    expect(
      (
        await curationApi.apply(
          id,
          {
            actionType: 'ACCEPT_EXISTING_ASSERTION',
            targetId: target,
            reason: 'Evidence validated',
          },
          key(),
        )
      ).status,
    ).toBe('APPLIED');
    await curationApi.apply(
      id,
      {
        actionType: 'WITHDRAW_ACCEPTED_ASSERTION',
        targetId: target,
        reason: 'Needs further review',
      },
      key(),
    );
    expect((await findingApi.get(id, fixtureId(130))).snapshot).toEqual(before.snapshot);
  });
  it('separates account operations from Project roles and distinguishes logout scopes', async () => {
    await authApi.profile('Updated name');
    expect((await authApi.me()).displayName).toBe('Updated name');
    await authApi.restore();
    await authApi.login({ email: demoUsers[3].email, password: 'Research123!' });
    await adminApi.status(demoUsers[1].id, 'SUSPENDED', 'Security review');
    expect((await adminApi.users()).items.find((user) => user.id === demoUsers[1].id)?.status).toBe(
      'SUSPENDED',
    );
    await adminApi.remove(demoUsers[2].id);
    await authApi.logout(true);
    expect(session.get()).toBeNull();
    await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
    await authApi.logout(false);
    expect(session.get()).toBeNull();
  });
  it('verifies a new account without automatically creating Project membership', async () => {
    const challenge = await authApi.register({
      email: 'new@example.test',
      password: 'Research123!',
      displayName: 'New researcher',
    });
    expect(challenge.expiresAt).toBeTruthy();
    await authApi.resend('new@example.test');
    await expect(
      authApi.verify({ email: 'new@example.test', otp: '000000' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect((await authApi.verify({ email: 'new@example.test', otp: '123456' })).status).toBe(
      'ACTIVE',
    );
    await authApi.login({ email: 'new@example.test', password: 'Research123!' });
    expect((await projectApi.list()).items).toHaveLength(0);
  });
  it('keeps lifecycle and membership permission gates independent', async () => {
    const project = await projectApi.get(id);
    expect(can(project, 'GRAPH_BUILD_INITIATE')).toBe(true);
    expect(writable(project)).toBe(true);
    project.status = 'ARCHIVED';
    expect(canResearch(project, 'GRAPH_QA')).toBe(false);
    project.currentMembership.status = 'REMOVED';
    expect(can(project, 'GRAPH_VIEW')).toBe(false);
    expect(mockState.projects.length).toBeGreaterThan(0);
  });
});
