import { HttpResponse } from 'msw';
import type { Domain, User } from '@/shared/api/types';
import { flattenDomains } from '@/shared/api/types';
import type { AuditEvent, DomainOntologyData } from '@/features/admin';
import type { OntologyImportInput, OntologyInput } from '@/features/admin/types';
import { pageOf } from './fixtures';
import { mockState as db } from './state';

const ok = (data: unknown, status = 200) =>
  HttpResponse.json({ code: status, message: 'Success', data }, { status });
const error = (request: Request, status: number, errorCode: string) =>
  HttpResponse.json(
    {
      code: status,
      errorCode,
      message: 'The mock administration request could not be completed.',
      path: new URL(request.url).pathname,
      timestamp: new Date().toISOString(),
      correlationId: request.headers.get('X-Correlation-ID'),
    },
    { status },
  );
function record(action: string, targetType: string, targetId: string, reason?: string) {
  db.auditEvents.unshift({
    id: crypto.randomUUID(),
    action,
    targetType,
    targetId,
    reason,
    actorUserId: db.user!.id,
    createdAt: new Date().toISOString(),
  });
}
function domainInputValid(body: Record<string, unknown>) {
  return (
    typeof body.code === 'string' &&
    Boolean(body.code.trim()) &&
    body.code.length <= 100 &&
    typeof body.name === 'string' &&
    Boolean(body.name.trim()) &&
    body.name.length <= 200
  );
}
function ontologyInput(body: Record<string, unknown>): OntologyInput | undefined {
  if (
    typeof body.releaseVersion !== 'string' ||
    !body.releaseVersion.trim() ||
    body.releaseVersion.length > 100
  )
    return;
  if (!Array.isArray(body.entityTypes) || !Array.isArray(body.relationTypes)) return;
  if (![...body.entityTypes, ...body.relationTypes].every((type) => type && domainInputValid(type)))
    return;
  return body as unknown as OntologyInput;
}
// An explicit UI provider double. These transitions do not verify backend authorization or persistence.
export function adminMock(request: Request, body: Record<string, unknown>) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (db.user?.systemRole !== 'ADMIN') return error(request, 403, 'ADMIN_REQUIRED');
  const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
  const size = Math.min(100, Math.max(1, Number(url.searchParams.get('size')) || 20));
  const key = request.headers.get('Idempotency-Key');
  const cacheKey = `${db.user.id}:${key}`;
  const fingerprint = JSON.stringify({ path, method, body });
  const previous = key ? db.idempotency.get(cacheKey) : undefined;
  if (previous)
    return previous.fingerprint === fingerprint
      ? ok(previous.body, previous.status)
      : error(request, 409, 'IDEMPOTENCY_CONFLICT');
  function command(data: unknown) {
    if (key)
      db.idempotency.set(cacheKey, { fingerprint, body: structuredClone(data), status: 201 });
    return ok(data, 201);
  }
  if (path === '/api/v1/admin/overview' && method === 'GET')
    return ok({
      accounts: db.users.length,
      activeAccounts: db.users.filter((user) => user.status === 'ACTIVE').length,
      suspendedAccounts: db.users.filter((user) => user.status === 'SUSPENDED').length,
      projects: db.projects.length,
      activeProjects: db.projects.filter((item) => item.project.status === 'ACTIVE').length,
      papers: db.papers.length,
      papersWithoutAbstract: db.papers.filter((entry) => !entry.paper.abstract).length,
      builds: db.builds.length,
      activeBuilds: db.builds.filter((build) => build.active).length,
      runningJobs: 0,
      failedJobsLast7Days: 0,
    });
  if (path === '/api/v1/admin/audit-events' && method === 'GET') {
    const events = db.auditEvents.filter((event) =>
      (['action', 'targetType', 'targetId'] as const).every(
        (field) => !url.searchParams.get(field) || event[field] === url.searchParams.get(field),
      ),
    );
    const result = pageOf<AuditEvent>(events, page, size);
    return ok({ items: result.items, ...result.page });
  }
  if (path === '/api/v1/admin/users' && method === 'GET')
    return ok(
      pageOf(
        db.users.filter(
          (user) =>
            !url.searchParams.get('status') || user.status === url.searchParams.get('status'),
        ),
        page,
        size,
      ),
    );
  if (path === '/api/v1/admin/users/deleted' && method === 'GET')
    return ok(pageOf([...db.deletedUsers.values()], page, size));
  const userMatch = path.match(/^\/api\/v1\/admin\/users\/([^/]+)(?:\/(status|restore))?$/);
  if (userMatch) {
    const id = decodeURIComponent(userMatch[1]);
    if (method === 'POST' && userMatch[2] === 'restore') {
      const deleted = db.deletedUsers.get(id);
      if (!deleted)
        return error(
          request,
          db.users.some((user) => user.id === id) ? 409 : 404,
          'INVALID_STATE_TRANSITION',
        );
      const restored: User = { ...deleted, status: 'SUSPENDED' };
      db.deletedUsers.delete(id);
      db.users.push(restored);
      record('USER_RESTORED', 'USER', id, 'Account restored as suspended');
      return ok(restored);
    }
    const user = db.users.find((item) => item.id === id);
    if (!user) return error(request, 404, 'RESOURCE_NOT_FOUND');
    if (method === 'PATCH' && userMatch[2] === 'status') {
      if (
        !['ACTIVE', 'SUSPENDED'].includes(String(body.status)) ||
        typeof body.reason !== 'string' ||
        !body.reason.trim()
      )
        return error(request, 422, 'VALIDATION_ERROR');
      user.status = body.status as User['status'];
      record('USER_STATUS_UPDATED', 'USER', id, body.reason);
      return ok(user);
    }
    if (method === 'DELETE' && !userMatch[2]) {
      db.deletedUsers.set(id, { ...user });
      db.users = db.users.filter((item) => item.id !== id);
      record('USER_SOFT_DELETED', 'USER', id, 'Account soft-deleted');
      if (db.user.id === id) {
        db.user = undefined;
        db.tokens.clear();
      }
      return new HttpResponse(null, { status: 204 });
    }
  }
  const catalog = '/api/v1/admin/research-domains';
  if (path === catalog) {
    if (method === 'GET') return ok(db.domains);
    if (method === 'POST') {
      if (!key) return error(request, 400, 'MALFORMED_REQUEST');
      if (
        !domainInputValid(body) ||
        (body.parentId !== undefined && typeof body.parentId !== 'string') ||
        !['DRAFT', 'ACTIVE', 'INACTIVE'].includes(String(body.status))
      )
        return error(request, 422, 'VALIDATION_ERROR');
      const all = flattenDomains(db.domains);
      if (all.some((item) => item.code === body.code))
        return error(request, 409, 'DUPLICATE_RESOURCE');
      const parent = all.find((item) => item.id === body.parentId);
      if (body.parentId && !parent) return error(request, 404, 'RESOURCE_NOT_FOUND');
      const domain: Domain = {
        id: crypto.randomUUID(),
        code: String(body.code),
        name: String(body.name),
        status: body.status as Domain['status'],
        parentId: parent?.id,
        level: parent ? parent.level + 1 : 0,
        displayOrder: Number(body.displayOrder),
        description: body.description as string | undefined,
        children: [],
      };
      (parent?.children ?? db.domains).push(domain);
      record('DOMAIN_CREATED', 'RESEARCH_DOMAIN', domain.id);
      return command(domain);
    }
  }
  const domainMatch = path.match(/^\/api\/v1\/admin\/research-domains\/([^/]+)(.*)$/);
  if (domainMatch) {
    const domain = flattenDomains(db.domains).find(
      (item) => item.id === decodeURIComponent(domainMatch[1]),
    );
    if (!domain) return error(request, 404, 'RESOURCE_NOT_FOUND');
    const tail = domainMatch[2];
    if (!tail && method === 'PATCH') {
      if (
        !domainInputValid(body) ||
        (body.parentId !== undefined && typeof body.parentId !== 'string')
      )
        return error(request, 422, 'VALIDATION_ERROR');
      const all = flattenDomains(db.domains);
      if (all.some((item) => item.id !== domain.id && item.code === body.code))
        return error(request, 409, 'DUPLICATE_RESOURCE');
      const parent = all.find((item) => item.id === body.parentId);
      if (body.parentId && !parent) return error(request, 404, 'RESOURCE_NOT_FOUND');
      if (parent && flattenDomains([domain]).some((item) => item.id === parent.id))
        return error(request, 409, 'INVALID_STATE_TRANSITION');
      const siblings = all.find((item) => item.id === domain.parentId)?.children ?? db.domains;
      siblings.splice(
        siblings.findIndex((item) => item.id === domain.id),
        1,
      );
      Object.assign(domain, {
        code: body.code,
        name: body.name,
        description: body.description,
        displayOrder: Number(body.displayOrder),
        parentId: parent?.id,
        level: parent ? parent.level + 1 : 0,
      });
      (parent?.children ?? db.domains).push(domain);
      record('DOMAIN_UPDATED', 'RESEARCH_DOMAIN', domain.id);
      return ok(domain);
    }
    if (tail === '/status' && method === 'PATCH') {
      if (
        !['ACTIVE', 'INACTIVE'].includes(String(body.status)) ||
        (domain.status === 'DRAFT' && body.status !== 'ACTIVE')
      )
        return error(request, 409, 'INVALID_STATE_TRANSITION');
      domain.status = body.status as Domain['status'];
      record('DOMAIN_STATUS_CHANGED', 'RESEARCH_DOMAIN', domain.id);
      return ok(domain);
    }
    const releases = db.ontologies.get(domain.id) ?? [];
    if (tail === '/ontology/releases' && method === 'GET') return ok([...releases].reverse());
    function releaseId(version: string) {
      const key = `${domain!.id}:${version}`;
      if (!db.ontologyIds.has(key)) db.ontologyIds.set(key, crypto.randomUUID());
      return db.ontologyIds.get(key)!;
    }
    if (tail === '/ontology' && method === 'GET') {
      const version = url.searchParams.get('releaseVersion');
      const release = version
        ? releases.find((item) => item.releaseVersion === version)
        : releases.at(-1);
      return release ? ok(release) : error(request, 404, 'RESOURCE_NOT_FOUND');
    }
    function definitions(input: OntologyInput) {
      const types = (items: OntologyInput['entityTypes']) =>
        items.map((item) => ({ ...item, id: crypto.randomUUID(), status: 'ACTIVE' as const }));
      return { entityTypes: types(input.entityTypes), relationTypes: types(input.relationTypes) };
    }
    if (tail === '/ontology/releases' && method === 'POST') {
      if (!key) return error(request, 400, 'MALFORMED_REQUEST');
      const input = ontologyInput(body);
      if (!input) return error(request, 422, 'VALIDATION_ERROR');
      if (releases.some((item) => item.releaseVersion === input.releaseVersion))
        return error(request, 409, 'DUPLICATE_RESOURCE');
      const release: DomainOntologyData = {
        domainId: domain.id,
        releaseVersion: input.releaseVersion,
        releaseStatus: 'DRAFT',
        ...definitions(input),
      };
      releases.push(release);
      db.ontologies.set(domain.id, releases);
      record('ONTOLOGY_RELEASE_CREATED', 'ONTOLOGY_RELEASE', releaseId(input.releaseVersion));
      return command(release);
    }
    const releaseMatch = tail.match(/^\/ontology\/([^/]+)(?:\/(publish|status|import))?$/);
    if (releaseMatch) {
      const release = releases.find(
        (item) => item.releaseVersion === decodeURIComponent(releaseMatch[1]),
      );
      if (!release) return error(request, 404, 'RESOURCE_NOT_FOUND');
      if (method === 'POST' && releaseMatch[2] === 'import') {
        if (!key) return error(request, 400, 'MALFORMED_REQUEST');
        if (release.releaseStatus !== 'DRAFT')
          return error(request, 409, 'INVALID_STATE_TRANSITION');
        if (!Array.isArray(body.entityTypes) || !Array.isArray(body.relationTypes))
          return error(request, 422, 'VALIDATION_ERROR');
        const input = body as unknown as OntologyImportInput;
        const all = [...input.entityTypes, ...input.relationTypes];
        if (
          all.length < 1 ||
          all.length > 500 ||
          !all.every(
            (item) =>
              item &&
              typeof item.name === 'string' &&
              item.name.trim().length > 0 &&
              item.name.length <= 200 &&
              (item.description === undefined ||
                (typeof item.description === 'string' && item.description.length <= 2000)),
          )
        )
          return error(request, 422, 'VALIDATION_ERROR');
        function add(
          incoming: OntologyImportInput['entityTypes'],
          existing: DomainOntologyData['entityTypes'],
        ) {
          const used = new Set(existing.map((item) => item.code.toUpperCase()));
          for (const item of incoming) {
            const base =
              item.name
                .trim()
                .replace(/[đĐ]/g, 'd')
                .normalize('NFKD')
                .replace(/[\u0300-\u036f]/g, '')
                .toUpperCase()
                .replace(/[^A-Z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .slice(0, 100)
                .replace(/_+$/g, '') || 'TYPE';
            let code = base;
            for (let suffix = 2; used.has(code); suffix += 1) {
              const ending = `_${suffix}`;
              code = `${base.slice(0, 100 - ending.length).replace(/_+$/g, '')}${ending}`;
            }
            used.add(code);
            existing.push({
              id: crypto.randomUUID(),
              code,
              name: item.name.trim(),
              description: item.description,
              status: 'ACTIVE',
            });
          }
        }
        add(input.entityTypes, release.entityTypes);
        add(input.relationTypes, release.relationTypes);
        record('ONTOLOGY_TYPES_IMPORTED', 'ONTOLOGY_RELEASE', releaseId(release.releaseVersion));
        const response = structuredClone(release);
        db.idempotency.set(cacheKey, { fingerprint, body: response, status: 200 });
        return ok(response);
      }
      if (['PUT', 'DELETE'].includes(method) || releaseMatch[2] === 'publish') {
        if (release.releaseStatus !== 'DRAFT')
          return error(request, 409, 'INVALID_STATE_TRANSITION');
        if (method === 'DELETE') {
          releases.splice(releases.indexOf(release), 1);
          record('ONTOLOGY_RELEASE_DELETED', 'ONTOLOGY_RELEASE', releaseId(release.releaseVersion));
          return new HttpResponse(null, { status: 204 });
        }
        if (method === 'PUT') {
          const input = ontologyInput(body);
          if (!input || input.releaseVersion !== release.releaseVersion)
            return error(request, 422, 'VALIDATION_ERROR');
          Object.assign(release, definitions(input));
          record('ONTOLOGY_RELEASE_UPDATED', 'ONTOLOGY_RELEASE', releaseId(release.releaseVersion));
          return ok(release);
        }
        if (method === 'POST' && releaseMatch[2] === 'publish') {
          releases.forEach((item) => {
            if (item !== release && item.releaseStatus === 'PUBLISHED') {
              item.releaseStatus = 'INACTIVE';
            }
          });
          release.releaseStatus = 'PUBLISHED';
          [...release.entityTypes, ...release.relationTypes].forEach((item) => {
            item.status = 'ACTIVE';
          });
          record(
            'ONTOLOGY_RELEASE_PUBLISHED',
            'ONTOLOGY_RELEASE',
            releaseId(release.releaseVersion),
          );
          return ok(release);
        }
      }
      if (method === 'PATCH' && releaseMatch[2] === 'status') {
        if (
          release.releaseStatus === 'DRAFT' ||
          !['PUBLISHED', 'INACTIVE'].includes(String(body.status))
        )
          return error(request, 409, 'INVALID_STATE_TRANSITION');
        if (body.status === 'PUBLISHED') {
          releases.forEach((item) => {
            if (item !== release && item.releaseStatus === 'PUBLISHED') {
              item.releaseStatus = 'INACTIVE';
            }
          });
        }
        release.releaseStatus = body.status as 'PUBLISHED' | 'INACTIVE';
        record(
          'ONTOLOGY_RELEASE_STATUS_CHANGED',
          'ONTOLOGY_RELEASE',
          releaseId(release.releaseVersion),
        );
        return ok(release);
      }
    }
  }
  return error(request, 404, 'RESOURCE_NOT_FOUND');
}
