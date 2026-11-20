import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { demoUsers, domain } from '@/mocks/fixtures';
import { session } from '@/shared/api/client';
import { authApi } from '@/features/auth/api';
import { adminApi } from '@/features/admin/api';
import { projectApi } from '@/features/project/api';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[3].email, password: 'Research123!' });
});
afterEach(() => {
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());
const input = { code: 'BIO', name: 'Biology', status: 'DRAFT' as const, displayOrder: 0 };
describe('Admin wire contracts', () => {
  it('keeps Admin draft domains outside the public active-only picker and replays create commands', async () => {
    const key = crypto.randomUUID();
    const created = await adminApi.createDomain(input, key);
    expect((await adminApi.createDomain(input, key)).id).toBe(created.id);
    expect(await adminApi.domains()).toHaveLength(2);
    expect((await projectApi.domains()).map((item) => item.id)).not.toContain(created.id);
    await expect(adminApi.createDomain({ ...input, name: 'Changed' }, key)).rejects.toMatchObject({
      status: 409,
      code: 'IDEMPOTENCY_CONFLICT',
    });
    await adminApi.domainStatus(created.id, 'ACTIVE');
    expect((await projectApi.domains()).map((item) => item.id)).toContain(created.id);
  });
  it('uses the declared draft PUT body and encodes release path segments', async () => {
    const releaseVersion = 'v1 review+';
    const payload = {
      releaseVersion,
      entityTypes: [{ code: 'METHOD', name: 'Method' }],
      relationTypes: [],
    };
    await adminApi.createRelease(domain.id, payload, crypto.randomUUID());
    server.use(
      http.put(
        `http://localhost:8080/api/v1/admin/research-domains/${domain.id}/ontology/:version`,
        async ({ request, params }) => {
          expect(params.version).toBe(releaseVersion);
          expect(await request.json()).toEqual(payload);
          return HttpResponse.json({
            code: 200,
            data: { ...payload, domainId: domain.id, releaseStatus: 'DRAFT' },
          });
        },
      ),
    );
    expect((await adminApi.updateRelease(domain.id, payload)).releaseVersion).toBe(releaseVersion);
    expect((await adminApi.ontology(domain.id, releaseVersion)).releaseStatus).toBe('DRAFT');
    expect((await adminApi.releases(domain.id)).map((item) => item.releaseVersion)).toEqual([
      releaseVersion,
    ]);
  });
  it('retains published definitions and rejects edits/deletion after publication', async () => {
    const payload = { releaseVersion: '1.0', entityTypes: [], relationTypes: [] };
    const key = crypto.randomUUID();
    await adminApi.createRelease(domain.id, payload, key);
    expect((await adminApi.createRelease(domain.id, payload, key)).releaseVersion).toBe('1.0');
    await adminApi.publishRelease(domain.id, '1.0');
    await expect(adminApi.updateRelease(domain.id, payload)).rejects.toMatchObject({ status: 409 });
    await expect(adminApi.deleteRelease(domain.id, '1.0')).rejects.toMatchObject({ status: 409 });
    expect((await adminApi.releaseStatus(domain.id, '1.0', 'INACTIVE')).releaseStatus).toBe(
      'INACTIVE',
    );
    expect((await adminApi.releaseStatus(domain.id, '1.0', 'PUBLISHED')).releaseStatus).toBe(
      'PUBLISHED',
    );
  });
  it('restores only deleted accounts as suspended and returns flat audit metadata', async () => {
    await adminApi.remove(demoUsers[1].id);
    expect((await adminApi.users()).items.some((user) => user.id === demoUsers[1].id)).toBe(false);
    expect((await adminApi.deletedUsers()).items.map((user) => user.id)).toEqual([demoUsers[1].id]);
    expect((await adminApi.restore(demoUsers[1].id)).status).toBe('SUSPENDED');
    expect((await adminApi.deletedUsers()).page.totalElements).toBe(0);
    await expect(adminApi.restore(demoUsers[1].id)).rejects.toMatchObject({ status: 409 });
    const events = await adminApi.audit(0, {
      action: 'USER_RESTORED',
      targetType: 'USER',
      targetId: demoUsers[1].id,
    });
    expect(events).toMatchObject({ page: 0, size: 20, totalElements: 1 });
    expect(events.items[0].targetId).toBe(demoUsers[1].id);
    expect(mockState.auditEvents).toHaveLength(2);
  });
  it('rejects Researcher access to all new Admin operations', async () => {
    await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
    const payload = { releaseVersion: '1.0', entityTypes: [], relationTypes: [] };
    const requests = [
      adminApi.domains(),
      adminApi.releases(domain.id),
      adminApi.deletedUsers(),
      adminApi.createDomain(input, crypto.randomUUID()),
      adminApi.updateDomain(domain.id, input),
      adminApi.domainStatus(domain.id, 'INACTIVE'),
      adminApi.ontology(domain.id),
      adminApi.createRelease(domain.id, payload, crypto.randomUUID()),
      adminApi.updateRelease(domain.id, payload),
      adminApi.publishRelease(domain.id, '1.0'),
      adminApi.releaseStatus(domain.id, '1.0', 'INACTIVE'),
      adminApi.deleteRelease(domain.id, '1.0'),
      adminApi.restore(demoUsers[1].id),
      adminApi.audit(),
    ];
    await Promise.all(
      requests.map((request) =>
        expect(request).rejects.toMatchObject({ status: 403, code: 'ADMIN_REQUIRED' }),
      ),
    );
  });
});
