import { http, HttpResponse } from 'msw';
import type { Envelope, Session, User } from '@/shared/api/types';
import { flattenDomains } from '@/shared/api/types';
import type { Invitation, PermissionCode, Project, ProjectRole } from '@/entities/project/types';
import type { Batch, PaperImport, ProjectPaper } from '@/entities/paper/types';
import { batchTerminal } from '@/entities/paper/types';
import type { Finding, FindingResultType } from '@/features/findings/types';
import {
  defaults,
  evidence,
  fixtureId,
  fixturePaper,
  jobFixture,
  member,
  pageOf,
  permissionCatalog,
  graphFixture,
  assertionFixtures,
  pdfFixture,
} from './fixtures';
import { mockState as db } from './state';
import { adminMock } from './admin';
const origin = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const ok = <T>(data: T, status = 200) =>
  HttpResponse.json({ code: status, message: 'Success', data } satisfies Envelope<T>, { status });
function fail(
  request: Request,
  status: number,
  errorCode: string,
  details?: { field: string; reason: string }[],
) {
  return HttpResponse.json(
    {
      code: status,
      errorCode,
      message: 'The mock request could not be completed.',
      path: new URL(request.url).pathname,
      timestamp: new Date().toISOString(),
      correlationId: request.headers.get('X-Correlation-ID') ?? fixtureId(999),
      ...(details ? { details } : {}),
    },
    { status },
  );
}
function issue(user: User) {
  const accessToken = `mock.${crypto.randomUUID()}`;
  db.tokens.add(accessToken);
  db.user = user;
  return {
    tokenType: 'Bearer',
    accessToken,
    expiresInSeconds: 900,
    refreshExpiresAt: new Date(Date.now() + 86400000).toISOString(),
    user,
  } satisfies Session;
}
function challenge() {
  return {
    challengeId: crypto.randomUUID(),
    emailMasked: 'd***@demo.scigraph.test',
    purpose: 'REGISTER',
    expiresAt: new Date(Date.now() + 600000).toISOString(),
    resendAvailableAt: new Date(Date.now() + 30000).toISOString(),
  };
}
const importedMethods = ['DOI', 'ARXIV_ID', 'SEARCH_CANDIDATE'];
const inputValid = (input: unknown): input is PaperImport =>
  typeof input === 'object' &&
  input !== null &&
  'method' in input &&
  importedMethods.includes(String(input.method)) &&
  'reference' in input &&
  typeof input.reference === 'string' &&
  input.reference.trim().length > 0 &&
  input.reference.length <= 2000;
function savePaper(projectId: string, ingestionMethod = 'UPLOAD_PDF') {
  const item = fixturePaper(db.papers.length + 1);
  item.paper.id = crypto.randomUUID();
  item.paper.projectId = projectId;
  item.paper.sourceType = ingestionMethod === 'UPLOAD_PDF' ? 'UPLOAD' : 'SEMANTIC_SCHOLAR';
  item.provenance.ingestionMethod = ingestionMethod;
  item.provenance.metadataSource =
    ingestionMethod === 'UPLOAD_PDF' ? 'User-provided fixture' : 'Synthetic provider metadata';
  db.papers.push(item);
  return item;
}
// Development/test-only adapter. It models contract outcomes, not backend security or scientific execution.
export const handlers = [
  http.all(`${origin}/api/v1/*`, async ({ request }) => {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const body: Record<string, unknown> =
      ['POST', 'PATCH', 'PUT'].includes(method) &&
      request.headers.get('content-type')?.includes('application/json')
        ? ((await request.json()) as Record<string, unknown>)
        : {};
    if (path === '/api/v1/auth/register' && method === 'POST') {
      if (
        typeof body.email !== 'string' ||
        typeof body.displayName !== 'string' ||
        typeof body.password !== 'string' ||
        body.password.length < 8 ||
        body.password.length > 128
      )
        return fail(request, 422, 'VALIDATION_ERROR', [
          { field: 'password', reason: 'Use 8–128 characters.' },
        ]);
      if (db.users.some((user) => user.email === body.email))
        return fail(request, 409, 'DUPLICATE_RESOURCE');
      db.users.push({
        id: crypto.randomUUID(),
        email: body.email,
        displayName: body.displayName,
        systemRole: 'RESEARCHER',
        status: 'PENDING_VERIFICATION',
        createdAt: new Date().toISOString(),
      });
      db.passwords.set(body.email, body.password);
      db.otpExpires.set(body.email, Date.now() + 600000);
      return ok(challenge(), 201);
    }
    if (path === '/api/v1/auth/email-verifications/resend') {
      if (
        typeof body.email === 'string' &&
        db.users.some((user) => user.email === body.email && user.status === 'PENDING_VERIFICATION')
      )
        db.otpExpires.set(body.email, Date.now() + 600000);
      return ok(challenge());
    }
    if (path === '/api/v1/auth/email-verifications/confirm') {
      const user = db.users.find((item) => item.email === body.email);
      if (!user || body.otp !== '123456' || (db.otpExpires.get(user.email) ?? 0) < Date.now())
        return fail(request, 422, 'VALIDATION_ERROR', [
          { field: 'otp', reason: 'The verification code is invalid.' },
        ]);
      user.status = 'ACTIVE';
      db.otpExpires.delete(user.email);
      db.verified.add(user.email);
      return ok(user);
    }
    if (path === '/api/v1/auth/login') {
      const user = db.users.find((item) => item.email === body.email);
      if (!user || body.password !== db.passwords.get(user.email))
        return fail(request, 401, 'INVALID_CREDENTIALS');
      if (user.status === 'PENDING_VERIFICATION') return fail(request, 403, 'EMAIL_NOT_VERIFIED');
      if (user.status !== 'ACTIVE') return fail(request, 403, 'ACCESS_DENIED');
      return ok(issue(user));
    }
    if (path === '/api/v1/auth/password-reset/request' && method === 'POST') {
      const user = db.users.find((item) => item.email === body.email && item.status === 'ACTIVE');
      if (user && db.passwords.has(user.email))
        db.passwordResetExpires.set(user.email, Date.now() + 600000);
      return ok(null);
    }
    if (path === '/api/v1/auth/password-reset/confirm' && method === 'POST') {
      if (
        typeof body.newPassword !== 'string' ||
        body.newPassword.length < 8 ||
        body.newPassword.length > 128
      )
        return fail(request, 422, 'VALIDATION_ERROR', [
          { field: 'newPassword', reason: 'Use 8–128 characters.' },
        ]);
      const user = db.users.find((item) => item.email === body.email && item.status === 'ACTIVE');
      if (
        !user ||
        !db.passwords.has(user.email) ||
        body.otp !== '123456' ||
        (db.passwordResetExpires.get(user.email) ?? 0) <= Date.now()
      )
        return fail(request, 401, 'INVALID_CREDENTIALS');
      db.passwordResetExpires.delete(user.email);
      db.passwords.set(user.email, body.newPassword);
      db.user = undefined;
      db.tokens.clear();
      return ok(null);
    }
    if (path === '/api/v1/auth/google' && method === 'POST') {
      const identity = db.googleCredentials.get(String(body.idToken));
      if (!identity) return fail(request, 401, 'INVALID_CREDENTIALS');
      const linked = db.googleLinks.get(identity.subject);
      const user = db.users.find((item) => item.id === linked);
      if (!user) return fail(request, 409, 'GOOGLE_LINK_REQUIRED');
      if (user.status !== 'ACTIVE') return fail(request, 403, 'ACCESS_DENIED');
      return ok(issue(user));
    }
    if (path === '/api/v1/auth/token/refresh')
      return db.user?.status === 'ACTIVE'
        ? ok(issue(db.user))
        : fail(request, 401, 'AUTHENTICATION_REQUIRED');
    const token = request.headers.get('Authorization')?.replace(/^Bearer /, '');
    const validBearer = Boolean(token && db.tokens.has(token));
    const cookieLogout = path === '/api/v1/auth/logout' && method === 'POST';
    if (
      !db.user ||
      db.user.status !== 'ACTIVE' ||
      (cookieLogout ? token !== undefined && !validBearer : !validBearer)
    )
      return fail(request, 401, 'AUTHENTICATION_REQUIRED');
    if (path === '/api/v1/auth/logout' || path === '/api/v1/auth/logout-all') {
      db.user = undefined;
      db.tokens.clear();
      return ok({});
    }
    if (path === '/api/v1/auth/password/change' && method === 'POST') {
      if (
        !db.passwords.has(db.user.email) ||
        body.currentPassword !== db.passwords.get(db.user.email)
      )
        return fail(request, 401, 'INVALID_CREDENTIALS');
      if (
        typeof body.newPassword !== 'string' ||
        body.newPassword.length < 8 ||
        body.newPassword.length > 128
      )
        return fail(request, 422, 'VALIDATION_ERROR', [
          { field: 'newPassword', reason: 'Use 8–128 characters.' },
        ]);
      db.passwords.set(db.user.email, body.newPassword);
      db.user = undefined;
      db.tokens.clear();
      return ok(null);
    }
    if (path === '/api/v1/auth/google/link' && method === 'POST') {
      const identity = db.googleCredentials.get(String(body.idToken));
      if (!identity) return fail(request, 401, 'INVALID_CREDENTIALS');
      if (identity.email.trim().toLowerCase() !== db.user.email.trim().toLowerCase())
        return fail(request, 403, 'ACCESS_DENIED');
      const linked = db.googleLinks.get(identity.subject);
      if (linked && linked !== db.user.id) return fail(request, 409, 'IDENTITY_ALREADY_LINKED');
      db.googleLinks.set(identity.subject, db.user.id);
      return ok(db.user);
    }
    if (path === '/api/v1/users/me') {
      if (method === 'PATCH') {
        if (
          typeof body.displayName !== 'string' ||
          !body.displayName.trim() ||
          body.displayName.length > 100
        )
          return fail(request, 422, 'VALIDATION_ERROR', [
            { field: 'displayName', reason: 'Provide a display name of up to 100 characters.' },
          ]);
        db.user.displayName = body.displayName;
      }
      return ok(db.user);
    }
    if (path === '/api/v1/research-domains') {
      const activeDomains = (domains: typeof db.domains): typeof db.domains =>
        domains.flatMap((domain) => {
          const children = activeDomains(domain.children);
          return domain.status === 'ACTIVE' ? [{ ...domain, children }] : children;
        });
      return ok(activeDomains(db.domains));
    }
    const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
    const size = Math.min(100, Math.max(1, Number(url.searchParams.get('size')) || 20));
    if (path.startsWith('/api/v1/admin/')) {
      return adminMock(request, body);
    }
    if (path === '/api/v1/projects' && method === 'GET') {
      const requestedStatus = url.searchParams.get('status');
      const visible = db.projects.flatMap((item) => {
        const own = item.members.find((m) => m.userId === db.user!.id && m.status === 'ACTIVE');
        const visibleStatus = requestedStatus
          ? requestedStatus !== 'PURGED' && item.project.status === requestedStatus
          : ['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(item.project.status);
        return own && visibleStatus ? [{ ...item.project, currentMembership: own }] : [];
      });
      return ok(pageOf(visible, page, size));
    }
    const commandKey = request.headers.get('Idempotency-Key');
    const fingerprint = JSON.stringify({ path, method, body });
    const previous = commandKey ? db.idempotency.get(`${db.user.id}:${commandKey}`) : undefined;
    if (previous)
      return previous.fingerprint === fingerprint
        ? ok(previous.body, previous.status)
        : fail(request, 409, 'IDEMPOTENCY_CONFLICT');
    function command<T>(data: T, status = 200) {
      if (commandKey)
        db.idempotency.set(`${db.user!.id}:${commandKey}`, { fingerprint, body: data, status });
      return ok(data, status);
    }
    if (path === '/api/v1/projects' && method === 'POST') {
      if (!commandKey) return fail(request, 400, 'MALFORMED_REQUEST');
      if (typeof body.name !== 'string' || body.name.trim().length < 3 || body.name.length > 150)
        return fail(request, 422, 'VALIDATION_ERROR', [
          { field: 'name', reason: 'Use 3–150 characters.' },
        ]);
      const id = crypto.randomUUID();
      const own = member(db.user, 'OWNER', id);
      const project: Project = {
        id,
        name: body.name,
        description: typeof body.description === 'string' ? body.description : undefined,
        researchDomainId:
          typeof body.researchDomainId === 'string' ? body.researchDomainId : undefined,
        status: 'DRAFT',
        currentMembership: own,
        createdAt: new Date().toISOString(),
      };
      db.projects.push({ project, members: [own] });
      return command(project, 201);
    }
    if (path === '/api/v1/jobs')
      return ok(
        pageOf(
          db.user.systemRole === 'ADMIN'
            ? [jobFixture]
            : db.projects.some(
                  (item) =>
                    item.project.id === jobFixture.projectId &&
                    item.members.some((m) => m.userId === db.user!.id && m.status === 'ACTIVE'),
                ) &&
                (!url.searchParams.get('projectId') ||
                  url.searchParams.get('projectId') === jobFixture.projectId)
              ? [jobFixture]
              : [],
          page,
          size,
        ),
      );
    const invitationPreviewMatch = path.match(/^\/api\/v1\/project-invitations\/([^/]+)$/);
    if (invitationPreviewMatch && method === 'GET') {
      const invite = db.invitations.find((item) => item.token === invitationPreviewMatch[1]);
      if (!invite) return fail(request, 409, 'INVITATION_INVALID_OR_USED');
      if (invite.email !== db.user.email) return fail(request, 403, 'INVITATION_EMAIL_MISMATCH');
      const target = db.projects.find((item) => item.project.id === invite.projectId);
      if (!target) return fail(request, 409, 'INVITATION_INVALID_OR_USED');
      return ok({
        projectId: target.project.id,
        projectName: target.project.name,
        role: invite.role,
        status:
          invite.status === 'PENDING' && Date.parse(invite.expiresAt) <= Date.now()
            ? 'EXPIRED'
            : invite.status,
        expiresAt: invite.expiresAt,
      });
    }
    const invitationMatch = path.match(
      /^\/api\/v1\/project-invitations\/([^/]+)\/(accept|decline)$/,
    );
    if (invitationMatch) {
      const invite = db.invitations.find((item) => item.token === invitationMatch[1]);
      if (!invite || invite.status !== 'PENDING')
        return fail(request, 409, 'INVITATION_INVALID_OR_USED');
      if (invite.email !== db.user.email) return fail(request, 403, 'INVITATION_EMAIL_MISMATCH');
      if (Date.parse(invite.expiresAt) <= Date.now())
        return fail(request, 409, 'INVITATION_EXPIRED');
      const target = db.projects.find((item) => item.project.id === invite.projectId);
      if (!target || !['DRAFT', 'ACTIVE'].includes(target.project.status))
        return fail(request, 409, 'PROJECT_MEMBERSHIP_LOCKED');
      if (invitationMatch[2] === 'accept') {
        if (target.members.some((item) => item.userId === db.user!.id && item.status === 'ACTIVE'))
          return fail(request, 409, 'DUPLICATE_RESOURCE');
        const membership = member(db.user, invite.role, target.project.id);
        target.members.push(membership);
        invite.status = 'ACCEPTED';
        return ok(membership);
      }
      invite.status = 'DECLINED';
      return ok(null);
    }
    const ownershipActionMatch = path.match(
      /^\/api\/v1\/ownership-transfers\/([^/]+)\/(accept|decline|cancel)$/,
    );
    if (ownershipActionMatch && method === 'POST') {
      const transfer = db.ownershipTransfers.find((item) => item.id === ownershipActionMatch[1]);
      if (!transfer) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      const action = ownershipActionMatch[2];
      const transferProject = db.projects.find((item) => item.project.id === transfer.projectId);
      const target = transferProject?.members.find(
        (item) => item.id === transfer.targetMemberId && item.status === 'ACTIVE',
      );
      const currentOwner = transferProject?.members.find(
        (item) => item.id === transfer.currentOwnerMemberId && item.status === 'ACTIVE',
      );
      if (action !== 'cancel' && (!target || target.userId !== db.user.id))
        return fail(request, 403, 'PERMISSION_DENIED');
      if (action === 'cancel' && (!currentOwner || currentOwner.userId !== db.user.id))
        return fail(request, 403, 'PERMISSION_DENIED');
      if (action === 'decline') {
        if (transfer.status === 'DECLINED') return ok(transfer);
        if (transfer.status !== 'PENDING_ACCEPTANCE')
          return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
        transfer.status = 'DECLINED';
        return ok(transfer);
      }
      if (action === 'cancel') {
        if (transfer.status === 'CANCELLED') return ok(transfer);
        if (transfer.status !== 'PENDING_ACCEPTANCE')
          return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
        transfer.status = 'CANCELLED';
        return ok(transfer);
      }
      if (!target) return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
      if (!currentOwner || currentOwner.role !== 'OWNER')
        return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
      if (transfer.status === 'ACCEPTED') return ok(transfer);
      if (transfer.status !== 'PENDING_ACCEPTANCE')
        return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
      currentOwner.role = 'RESEARCHER';
      currentOwner.effectivePermissions = defaults('RESEARCHER');
      currentOwner.permissionOverrides = [];
      target.role = 'OWNER';
      target.effectivePermissions = defaults('OWNER');
      target.permissionOverrides = [];
      transfer.status = 'ACCEPTED';
      transfer.acceptedAt = new Date().toISOString();
      return ok(transfer);
    }
    const match = path.match(/^\/api\/v1\/projects\/([^/]+)(.*)$/);
    if (!match) return fail(request, 404, 'RESOURCE_NOT_FOUND');
    const projectId = match[1];
    const suffix = match[2];
    const record = db.projects.find((item) => item.project.id === projectId);
    const membership = record?.members.find(
      (item) => item.userId === db.user!.id && item.status === 'ACTIVE',
    );
    if (!record || !membership) return fail(request, 404, 'RESOURCE_NOT_FOUND');
    const project = { ...record.project, currentMembership: membership };
    const permitted = (permission: PermissionCode) =>
      membership.effectivePermissions.includes(permission);
    const owner = membership.role === 'OWNER';
    const mutable = ['DRAFT', 'ACTIVE'].includes(project.status);
    const scientific = project.status === 'ACTIVE';
    function researchResult(resultType: FindingResultType, payload: Record<string, unknown>) {
      const snapshot = { ...payload, resultId: crypto.randomUUID() };
      db.researchResults.set(snapshot.resultId, {
        projectId,
        resultType,
        snapshot: structuredClone(snapshot),
      });
      return snapshot;
    }
    function applyCuration(input: Record<string, unknown>) {
      const type = String(input.actionType);
      const assertion = db.assertions.find((item) => item.id === input.targetId);
      if (type === 'ACCEPT_EXISTING_ASSERTION' || type === 'WITHDRAW_ACCEPTED_ASSERTION') {
        if (
          !assertion ||
          !assertion.active ||
          !assertion.valid ||
          (type === 'ACCEPT_EXISTING_ASSERTION' && assertion.status !== 'NEEDS_REVIEW') ||
          (type === 'WITHDRAW_ACCEPTED_ASSERTION' && assertion.status !== 'ACCEPTED')
        )
          return 'INVALID_STATE';
        assertion.status = type === 'ACCEPT_EXISTING_ASSERTION' ? 'ACCEPTED' : 'NEEDS_REVIEW';
        db.graph.edges
          .filter(
            (edge) =>
              edge.sourceId === assertion.subjectEntityId &&
              edge.targetId === assertion.objectEntityId &&
              edge.relationType === assertion.relationType,
          )
          .forEach((edge) => {
            edge.status = assertion.status;
          });
      } else if (type === 'DELETE_EXISTING_ENTITY') {
        db.graph.nodes = db.graph.nodes.filter((item) => item.id !== input.targetId);
        db.graph.edges = db.graph.edges.filter(
          (item) => item.sourceId !== input.targetId && item.targetId !== input.targetId,
        );
        db.assertions
          .filter(
            (item) =>
              item.subjectEntityId === input.targetId || item.objectEntityId === input.targetId,
          )
          .forEach((item) => {
            item.active = false;
          });
      } else if (type === 'DELETE_EXISTING_RELATION') {
        const edge = db.graph.edges.find((item) => item.id === input.targetId);
        if (!edge) return 'NOT_FOUND';
        db.graph.edges = db.graph.edges.filter((item) => item.id !== edge.id);
        db.assertions
          .filter(
            (item) =>
              item.subjectEntityId === edge.sourceId && item.objectEntityId === edge.targetId,
          )
          .forEach((item) => {
            item.active = false;
          });
      } else if (type === 'MERGE_EXISTING_ENTITIES') {
        if (
          input.targetId === input.mergeTargetEntityId ||
          !db.graph.nodes.some((item) => item.id === input.targetId) ||
          !db.graph.nodes.some((item) => item.id === input.mergeTargetEntityId)
        )
          return 'FAILED_VALIDATION';
        db.graph.nodes = db.graph.nodes.filter((item) => item.id !== input.targetId);
        const targetId = String(input.mergeTargetEntityId);
        db.graph.edges.forEach((edge) => {
          if (edge.sourceId === input.targetId) edge.sourceId = targetId;
          if (edge.targetId === input.targetId) edge.targetId = targetId;
        });
        db.assertions.forEach((item) => {
          if (item.subjectEntityId === input.targetId) item.subjectEntityId = targetId;
          if (item.objectEntityId === input.targetId) item.objectEntityId = targetId;
        });
      } else return 'INVALID';
      return 'APPLIED';
    }
    if (suffix === '' && method === 'GET') return ok(project);
    if (suffix === '' && method === 'PATCH') {
      if (!mutable || !permitted('PROJECT_METADATA_EDIT'))
        return fail(request, 403, 'PERMISSION_DENIED');
      if (body.researchDomainId && project.status !== 'DRAFT')
        return fail(request, 409, 'INVALID_STATE_TRANSITION');
      Object.assign(record.project, body);
      return ok({ ...record.project, currentMembership: membership });
    }
    if (suffix === '/permissions') return ok(permissionCatalog);
    if (suffix === '/ownership-transfers/pending' && method === 'GET') {
      const transfer = db.ownershipTransfers.find(
        (item) => item.projectId === projectId && item.status === 'PENDING_ACCEPTANCE',
      );
      return ok(
        transfer && [transfer.currentOwnerMemberId, transfer.targetMemberId].includes(membership.id)
          ? transfer
          : null,
      );
    }
    if (suffix === '/ownership-transfers' && method === 'POST') {
      if (!owner || !mutable || !permitted('OWNERSHIP_TRANSFER'))
        return fail(request, 403, 'PERMISSION_DENIED');
      const target = record.members.find(
        (item) => item.id === body.targetMemberId && item.status === 'ACTIVE',
      );
      if (!target || target.role === 'OWNER')
        return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
      const existing = db.ownershipTransfers.find(
        (item) => item.projectId === projectId && item.status === 'PENDING_ACCEPTANCE',
      );
      if (existing) {
        if (existing.targetMemberId === target.id) return ok(existing, 201);
        return fail(request, 409, 'OWNERSHIP_TRANSFER_INVALID');
      }
      const transfer = {
        id: crypto.randomUUID(),
        projectId,
        currentOwnerMemberId: membership.id,
        targetMemberId: target.id,
        status: 'PENDING_ACCEPTANCE' as const,
        createdAt: new Date().toISOString(),
      };
      db.ownershipTransfers.push(transfer);
      return ok(transfer, 201);
    }
    if (
      (['/archive', '/unarchive', '/activate', '/restore'].includes(suffix) && method === 'POST') ||
      (suffix === '/permanent-delete' && method === 'DELETE') ||
      (suffix === '' && method === 'DELETE')
    ) {
      if (!owner || !permitted('PROJECT_LIFECYCLE_MANAGE'))
        return fail(request, 403, 'PERMISSION_DENIED');
      const activeDomain = flattenDomains(db.domains).some(
        (domain) => domain.id === project.researchDomainId && domain.status === 'ACTIVE',
      );
      if (suffix === '/activate' && project.status === 'DRAFT') {
        if (!activeDomain || project.name.trim().length < 3 || project.name.length > 150)
          return fail(request, 409, 'INVALID_STATE_TRANSITION');
        record.project.status = 'ACTIVE';
      } else if (suffix === '/restore' && project.status === 'RECYCLE_BIN') {
        if (
          !record.preDeleteStatus ||
          !(Date.parse(project.purgeAfter ?? '') > Date.now()) ||
          (record.preDeleteStatus === 'ACTIVE' && !activeDomain)
        )
          return fail(request, 409, 'INVALID_STATE_TRANSITION');
        record.project.status = record.preDeleteStatus;
        delete record.preDeleteStatus;
        delete record.project.deletedAt;
        delete record.project.purgeAfter;
      } else if (suffix === '/archive' && project.status === 'ACTIVE')
        record.project.status = 'ARCHIVED';
      else if (suffix === '/unarchive' && project.status === 'ARCHIVED')
        record.project.status = 'ACTIVE';
      else if (suffix === '' && ['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(project.status)) {
        record.preDeleteStatus = project.status as 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
        record.project.status = 'RECYCLE_BIN';
        record.project.deletedAt = new Date().toISOString();
        record.project.purgeAfter = new Date(Date.now() + 30 * 86400000).toISOString();
      } else if (suffix === '/permanent-delete' && project.status === 'RECYCLE_BIN') {
        db.projects = db.projects.filter((item) => item.project.id !== projectId);
        return new HttpResponse(null, { status: 204 });
      } else return fail(request, 409, 'INVALID_STATE_TRANSITION');
      if (suffix === '') return HttpResponse.json({ code: 200, message: 'Success' });
      return ok({ ...record.project, currentMembership: membership });
    }
    if (suffix.startsWith('/members')) {
      if (suffix === '/members' && method === 'GET')
        return ok(
          pageOf(
            record.members.filter((member) => member.status === 'ACTIVE'),
            page,
            size,
          ),
        );
      const memberId = suffix.split('/')[2];
      const target = record.members.find(
        (item) => item.id === memberId || (memberId === 'me' && item.userId === db.user!.id),
      );
      if (!target) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      if (project.status === 'RECYCLE_BIN') return fail(request, 409, 'PROJECT_MEMBERSHIP_LOCKED');
      if (method === 'DELETE') {
        if (!(mutable || project.status === 'ARCHIVED') || target.role === 'OWNER')
          return fail(request, 409, 'OWNER_TRANSFER_REQUIRED');
        if (!owner && target.userId !== db.user.id) return fail(request, 403, 'PERMISSION_DENIED');
        target.status = memberId === 'me' ? 'LEFT' : 'REMOVED';
        return ok(target);
      }
      if (!owner || !mutable || target.role === 'OWNER')
        return fail(request, 403, 'PERMISSION_DENIED');
      if (method === 'PATCH') {
        if (!['RESEARCHER', 'CURATOR'].includes(String(body.role)))
          return fail(request, 422, 'VALIDATION_ERROR');
        target.role = body.role as ProjectRole;
        target.effectivePermissions = defaults(target.role);
        return ok(target);
      }
      if (method === 'PUT' && suffix.endsWith('/permission-overrides')) {
        const overrides = body.overrides as {
          permissionCode: PermissionCode;
          effect: 'ALLOW' | 'DENY';
          reason: string;
        }[];
        if (
          !Array.isArray(overrides) ||
          overrides.some(
            (item) => !permissionCatalog.find((p) => p.code === item.permissionCode)?.customizable,
          )
        )
          return fail(request, 403, 'PROTECTED_PERMISSION');
        target.permissionOverrides = overrides;
        target.effectivePermissions = defaults(target.role);
        for (const input of overrides) {
          target.effectivePermissions = target.effectivePermissions.filter(
            (code) => code !== input.permissionCode,
          );
          if (input.effect === 'ALLOW') target.effectivePermissions.push(input.permissionCode);
        }
        return ok(target);
      }
    }
    if (suffix.startsWith('/invitations')) {
      if (!owner) return fail(request, 403, 'PERMISSION_DENIED');
      if (suffix === '/invitations' && method === 'GET')
        return ok(
          pageOf(
            db.invitations
              .filter((item) => item.projectId === projectId)
              .map(({ token: unused, ...item }) => {
                void unused;
                return item;
              }),
            page,
            size,
          ),
        );
      if (!mutable) return fail(request, 409, 'PROJECT_MEMBERSHIP_LOCKED');
      if (method === 'POST') {
        if (
          !['RESEARCHER', 'CURATOR'].includes(String(body.role)) ||
          typeof body.email !== 'string'
        )
          return fail(request, 422, 'VALIDATION_ERROR');
        if (
          db.invitations.some(
            (item) =>
              item.projectId === projectId &&
              item.email === body.email &&
              item.status === 'PENDING',
          )
        )
          return fail(request, 409, 'INVALID_STATE_TRANSITION');
        const createdAt = new Date();
        const invite: Invitation & { token: string } = {
          id: crypto.randomUUID(),
          projectId,
          email: body.email,
          role: body.role as 'RESEARCHER' | 'CURATOR',
          status: 'PENDING',
          createdAt: createdAt.toISOString(),
          expiresAt: new Date(createdAt.getTime() + 7 * 86400000).toISOString(),
          token: crypto.randomUUID(),
        };
        db.invitations.push(invite);
        const { token: unused, ...result } = invite;
        void unused;
        return command(result, 201);
      }
      const invite = db.invitations.find(
        (item) => item.id === suffix.split('/')[2] && item.projectId === projectId,
      );
      if (!invite) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      invite.status = 'REVOKED';
      return ok(invite);
    }
    if (suffix.startsWith('/paper-ingestion-batches')) {
      const parts = suffix.split('/');
      if (parts.length === 2 && method === 'POST') {
        if (!scientific || !permitted('PAPER_INGEST'))
          return fail(request, 403, 'PERMISSION_DENIED');
        if (
          !Array.isArray(body.items) ||
          !body.items.length ||
          body.items.length > 100 ||
          !body.items.every(inputValid)
        )
          return fail(request, 422, 'VALIDATION_ERROR', [
            { field: 'items', reason: 'Provide 1–100 supported references.' },
          ]);
        if (db.batches.some((item) => item.projectId === projectId && !batchTerminal(item.status)))
          return fail(request, 409, 'INVALID_STATE_TRANSITION');
        const batch: Batch = {
          batchId: crypto.randomUUID(),
          projectId,
          status: 'QUEUED',
          totalItems: body.items.length,
          completedItems: 0,
          createdAt: new Date().toISOString(),
          items: body.items.map((item) => ({
            itemId: crypto.randomUUID(),
            method: item.method,
            reference: item.reference,
            status: 'CANDIDATE',
          })),
        };
        db.batches.push(batch);
        return command(batch, 202);
      }
      const batch = db.batches.find(
        (item) => item.batchId === parts[2] && item.projectId === projectId,
      );
      if (!batch) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      if (suffix.endsWith('/cancel')) {
        if (!scientific || !permitted('PAPER_INGEST_CANCEL'))
          return fail(request, 403, 'PERMISSION_DENIED');
        if (batchTerminal(batch.status)) return fail(request, 409, 'INVALID_STATE_TRANSITION');
        batch.status = 'CANCEL_REQUESTED';
        return ok(batch);
      }
      if (!batchTerminal(batch.status)) {
        if (batch.status === 'CANCEL_REQUESTED') {
          batch.items
            .filter((item) => item.status === 'CANDIDATE')
            .forEach((item) => {
              item.status = 'CANCELLED';
            });
          batch.status = batch.items.some((item) => item.status === 'READY')
            ? 'PARTIALLY_CANCELLED'
            : 'CANCELLED';
          batch.completedItems = batch.totalItems;
        } else {
          batch.items
            .filter((item) => item.status === 'CANDIDATE')
            .slice(0, 4)
            .forEach((item) => {
              if (item.reference.includes('unavailable')) {
                item.status = 'FAILED';
                item.outcomeCode = 'SOURCE_RETRIEVAL_FAILED';
              } else {
                item.status = 'READY';
                item.paperId = savePaper(projectId, item.method).paper.id;
              }
            });
          batch.completedItems = batch.items.filter((item) => item.status !== 'CANDIDATE').length;
          batch.status =
            batch.completedItems === batch.totalItems
              ? batch.items.some((item) => item.status === 'FAILED')
                ? 'PARTIAL'
                : 'SUCCEEDED'
              : 'RUNNING';
        }
      }
      return ok(batch);
    }
    if (suffix === '/paper-searches') {
      if (!permitted('PAPER_SEARCH') || !scientific) return fail(request, 403, 'PERMISSION_DENIED');
      const { query, yearFrom, yearTo, sources } = body;
      if (
        typeof query !== 'string' ||
        !query.trim() ||
        query.length < 2 ||
        query.length > 1000 ||
        [yearFrom, yearTo].some(
          (year) =>
            year !== undefined &&
            (typeof year !== 'number' || !Number.isInteger(year) || year < 1000 || year > 3000),
        ) ||
        (typeof yearFrom === 'number' && typeof yearTo === 'number' && yearFrom > yearTo) ||
        (sources !== undefined &&
          (!Array.isArray(sources) ||
            sources.length > 1 ||
            sources.some((source) => source !== 'SEMANTIC_SCHOLAR')))
      )
        return fail(request, 422, 'VALIDATION_ERROR');
      return ok([
        {
          candidateId: fixtureId(150),
          title: 'Synthetic candidate paper',
          source: 'SEMANTIC_SCHOLAR',
          sourceReference: 'fixture:paper',
          fullTextAvailability: 'AVAILABLE',
        },
      ]);
    }
    if (suffix === '/papers/import' || suffix === '/papers/upload') {
      if (!scientific || !permitted('PAPER_INGEST')) return fail(request, 403, 'PERMISSION_DENIED');
      if (suffix.endsWith('/upload')) {
        const multipart = await request.formData();
        const file = multipart.get('file');
        if (!file || typeof file === 'string' || file.size === 0)
          return fail(request, 422, 'VALIDATION_ERROR');
      } else if (!inputValid(body)) return fail(request, 422, 'VALIDATION_ERROR');
      const item = savePaper(
        projectId,
        suffix.endsWith('/upload') ? 'UPLOAD_PDF' : String(body.method),
      );
      return command(
        {
          ingestionRunId: item.provenance.ingestionRunId,
          paperId: item.paper.id,
          method: suffix.endsWith('/upload') ? 'UPLOAD_PDF' : body.method,
          status: 'STAGED',
          outcome: 'CREATED',
        },
        202,
      );
    }
    if (suffix === '/papers') {
      const query = url.searchParams.get('query')?.trim().toLowerCase();
      const year = url.searchParams.get('publicationYear');
      const source = url.searchParams.get('source');
      const status = url.searchParams.get('status');
      const warning = url.searchParams.get('hasWarning');
      const sortBy = url.searchParams.get('sortBy') ?? 'ADDED_AT';
      const direction = url.searchParams.get('sortDirection') ?? 'DESC';
      if (
        (query !== undefined && (!query || query.length > 200)) ||
        (year !== null &&
          (!Number.isInteger(Number(year)) || Number(year) < 1000 || Number(year) > 3000)) ||
        (source !== null && !['UPLOAD', 'SEMANTIC_SCHOLAR'].includes(source)) ||
        (status !== null && !['READY', 'PARTIAL', 'FAILED'].includes(status)) ||
        (warning !== null && !['true', 'false'].includes(warning)) ||
        !['ADDED_AT', 'TITLE', 'PUBLICATION_YEAR', 'SOURCE', 'STATUS'].includes(sortBy) ||
        !['ASC', 'DESC'].includes(direction)
      )
        return fail(request, 422, 'VALIDATION_ERROR');
      const items = db.papers.filter(
        (item) =>
          item.paper.projectId === projectId &&
          item.linked &&
          (!query ||
            [item.paper.title, item.paper.doi, item.paper.arxivId, item.paper.externalId].some(
              (value) => value?.toLowerCase().includes(query),
            )) &&
          (year === null || item.paper.publicationYear === Number(year)) &&
          (source === null || item.paper.sourceType === source) &&
          (status === null || item.status === status) &&
          (warning === null || Boolean(item.domainSoftWarning) === (warning === 'true')),
      );
      const sortValue = (item: ProjectPaper) => {
        switch (sortBy) {
          case 'TITLE':
            return item.paper.title.toLowerCase();
          case 'PUBLICATION_YEAR':
            return item.paper.publicationYear;
          case 'SOURCE':
            return item.paper.sourceType;
          case 'STATUS':
            return item.status;
          default:
            return item.addedAt;
        }
      };
      items.sort((a, b) => {
        const left = sortValue(a),
          right = sortValue(b);
        if (left === undefined) return right === undefined ? 0 : 1;
        if (right === undefined) return -1;
        const compared =
          typeof left === 'number' && typeof right === 'number'
            ? left - right
            : String(left).localeCompare(String(right));
        return (direction === 'ASC' ? compared : -compared) || a.paper.id.localeCompare(b.paper.id);
      });
      return ok(pageOf(items, page, size));
    }
    if (suffix.startsWith('/papers/')) {
      const paperId = suffix.split('/')[2];
      const item = db.papers.find(
        (value) =>
          value.paper.projectId === projectId && value.paper.id === paperId && value.linked,
      );
      if (!item) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      if (suffix.includes('/content/')) {
        const download = suffix.endsWith('/download');
        if (
          !permitted(download ? 'PAPER_CONTENT_DOWNLOAD' : 'PAPER_CONTENT_VIEW') ||
          item.provenance.accessLevel === 'METADATA_ONLY' ||
          (download && item.provenance.accessLevel !== 'DOWNLOAD_ALLOWED')
        )
          return fail(request, 403, 'PERMISSION_DENIED');
        return new HttpResponse(pdfFixture, {
          headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' },
        });
      }
      if (suffix.endsWith('/processing-versions')) {
        if (method === 'POST') {
          if (!scientific || !permitted('PAPER_REPROCESS'))
            return fail(request, 403, 'PERMISSION_DENIED');
          const previous = db.processingVersions
            .filter((version) => version.projectId === projectId && version.paperId === paperId)
            .sort((left, right) => right.versionNumber - left.versionNumber)[0];
          const version = {
            ...structuredClone(previous),
            id: crypto.randomUUID(),
            versionNumber: (previous?.versionNumber ?? 0) + 1,
            jobId: crypto.randomUUID(),
            status: 'QUEUED' as const,
            previousProcessingVersionId: previous?.id,
            parseArtifact: { available: false },
            chunkArtifact: { available: false },
            issueCodes: [],
            createdAt: new Date().toISOString(),
            completedAt: undefined,
            durationSeconds: undefined,
          };
          db.processingVersions.push(version);
          return command(version, 202);
        }
        return ok(
          db.processingVersions
            .filter((version) => version.projectId === projectId && version.paperId === paperId)
            .sort((left, right) => right.versionNumber - left.versionNumber),
        );
      }
      const processingVersionMatch = suffix.match(/\/processing-versions\/([^/]+)$/);
      if (processingVersionMatch && method === 'GET') {
        const version = db.processingVersions.find(
          (item) =>
            item.projectId === projectId &&
            item.paperId === paperId &&
            item.id === processingVersionMatch[1],
        );
        return version ? ok(version) : fail(request, 404, 'RESOURCE_NOT_FOUND');
      }
      if (method === 'DELETE') {
        if (!scientific || !owner) return fail(request, 403, 'PERMISSION_DENIED');
        item.linked = false;
        return ok(item.paper);
      }
      return ok(item.paper);
    }
    if (suffix.startsWith('/graph-builds')) {
      if (suffix === '/graph-builds' && method === 'GET')
        return ok(
          pageOf(
            db.builds.filter((item) => item.projectId === projectId),
            page,
            size,
          ),
        );
      if (suffix === '/graph-builds' && method === 'POST') {
        if (!scientific || !owner) return fail(request, 403, 'PERMISSION_DENIED');
        if (
          db.builds.some(
            (item) => item.projectId === projectId && !['ACTIVE', 'FAILED'].includes(item.status),
          )
        )
          return fail(request, 409, 'CONFLICTING_BUILD_RUNNING');
        if (
          !Array.isArray(body.paperIds) ||
          !body.paperIds.length ||
          !body.paperIds.every((id) =>
            db.papers.some(
              (item) =>
                item.paper.projectId === projectId &&
                item.paper.id === id &&
                item.status === 'READY' &&
                item.linked,
            ),
          )
        )
          return fail(request, 409, 'PAPER_NOT_READY');
        const build = {
          id: crypto.randomUUID(),
          projectId,
          paperIds: body.paperIds as string[],
          papers: (body.paperIds as string[]).map((paperId) => {
            const selected = db.papers.find((item) => item.paper.id === paperId);
            return {
              paperId,
              title: selected?.paper.title,
              authors: selected?.paper.authors,
              publicationYear: selected?.paper.publicationYear,
              venue: selected?.paper.venue,
              doi: selected?.paper.doi,
              arxivId: selected?.paper.arxivId,
              sourceSha256: selected?.paper.contentSha256,
              processingRunId: selected?.provenance.ingestionRunId,
              processingConfigId: 'synthetic-processing-v1',
            };
          }),
          jobId: crypto.randomUUID(),
          buildNumber: db.builds.length + 1,
          status: 'QUEUED' as const,
          active: false,
          createdAt: new Date().toISOString(),
        };
        db.builds.push(build);
        return command(
          {
            graphBuild: build,
            job: { ...jobFixture, id: build.jobId, status: 'QUEUED', targetId: build.id },
          },
          202,
        );
      }
      const activateMatch = suffix.match(/^\/graph-builds\/([^/]+)\/activate$/);
      if (activateMatch && method === 'POST') {
        if (!scientific || !owner) return fail(request, 403, 'PERMISSION_DENIED');
        const target = db.builds.find(
          (item) => item.projectId === projectId && item.id === activateMatch[1],
        );
        if (!target) return fail(request, 404, 'RESOURCE_NOT_FOUND');
        if (!target.active && target.status !== 'SUPERSEDED')
          return fail(request, 409, 'BUILD_NOT_READY');
        db.builds
          .filter((item) => item.projectId === projectId)
          .forEach((item) => {
            item.active = item.id === target.id;
            if (!item.active && item.status === 'ACTIVE') item.status = 'SUPERSEDED';
          });
        target.status = 'ACTIVE';
        target.active = true;
        target.activatedAt = new Date().toISOString();
        db.graph.buildId = target.id;
        return ok(target);
      }
      const build = db.builds.find(
        (item) =>
          item.projectId === projectId &&
          (suffix.endsWith('/active') ? item.active : item.id === suffix.split('/')[2]),
      );
      if (!build) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      if (['QUEUED', 'RUNNING', 'VALIDATING'].includes(build.status)) {
        build.status =
          build.status === 'QUEUED'
            ? 'RUNNING'
            : build.status === 'RUNNING'
              ? 'VALIDATING'
              : 'ACTIVE';
        if (build.status === 'ACTIVE') {
          db.builds
            .filter((item) => item.projectId === projectId)
            .forEach((item) => {
              item.active = item.id === build.id;
            });
          db.graph = structuredClone(graphFixture);
          db.assertions = structuredClone(assertionFixtures);
          db.graph.buildId = build.id;
          db.graph.nodes.forEach((node) => {
            node.buildId = build.id;
          });
          db.graph.edges.forEach((edge) => {
            edge.buildId = build.id;
          });
          db.assertions.forEach((assertion) => {
            assertion.buildId = build.id;
          });
        }
      }
      return ok(build);
    }
    if (suffix.startsWith('/graph/')) {
      if (!db.builds.some((item) => item.projectId === projectId && item.active))
        return fail(request, 404, 'ACTIVE_BUILD_NOT_FOUND');
      const required: PermissionCode =
        suffix === '/graph/qa'
          ? 'GRAPH_QA'
          : suffix.startsWith('/graph/hidden-paths')
            ? 'GRAPH_HIDDEN_PATH_DISCOVER'
            : suffix === '/graph/assertions'
              ? 'GRAPH_REVIEW'
              : suffix === '/graph/curation-actions' ||
                  suffix.startsWith('/graph/my-curation-requests')
                ? 'GRAPH_CURATION_REQUEST'
                : suffix.startsWith('/graph/curation-requests')
                  ? 'GRAPH_CURATE'
                  : suffix.endsWith('/evidence')
                    ? 'GRAPH_EVIDENCE_VIEW'
                    : 'GRAPH_VIEW';
      if (!permitted(required)) return fail(request, 403, 'PERMISSION_DENIED');
      if (method === 'POST' && suffix !== '/graph/query' && !scientific)
        return fail(request, 403, 'PERMISSION_DENIED');
      if (suffix === '/graph/query') {
        if (body.text !== undefined && (typeof body.text !== 'string' || body.text.length > 2000))
          return fail(request, 422, 'VALIDATION_ERROR');
        const overview = body.queryType === 'SEARCH' && !String(body.text ?? '').trim();
        if (overview) {
          const offset = typeof body.offset === 'number' ? body.offset : 0;
          const limit = typeof body.maxNodes === 'number' ? body.maxNodes : 100;
          if (!Number.isInteger(offset) || offset < 0 || limit < 1 || limit > 500)
            return fail(request, 422, 'VALIDATION_ERROR');
          const ordered = [...db.graph.nodes].sort(
            (left, right) =>
              left.label.localeCompare(right.label) || left.id.localeCompare(right.id),
          );
          const selected = ordered.slice(offset, offset + limit);
          const ids = new Set(selected.map((node) => node.id));
          return ok({
            ...db.graph,
            truncated: offset + limit < ordered.length,
            nodes: selected,
            edges: db.graph.edges.filter((edge) => ids.has(edge.sourceId)),
          });
        }
        const text = String(body.text ?? '').toLowerCase();
        const seeds = db.graph.nodes.filter((node) =>
          body.queryType === 'NEIGHBORHOOD'
            ? Array.isArray(body.entityIds) && body.entityIds.includes(node.id)
            : node.label.toLowerCase().includes(text),
        );
        const ids = new Set(seeds.map((node) => node.id));
        const depth = typeof body.maxDepth === 'number' ? Math.min(body.maxDepth, 5) : 2;
        for (let hop = 0; hop < depth; hop++) {
          const previous = new Set(ids);
          for (const edge of db.graph.edges)
            if (previous.has(edge.sourceId) || previous.has(edge.targetId)) {
              ids.add(edge.sourceId);
              ids.add(edge.targetId);
            }
        }
        const matching = db.graph.nodes.filter((node) => ids.has(node.id));
        const limit = typeof body.maxNodes === 'number' ? body.maxNodes : 100;
        const selected = matching.slice(0, limit);
        return ok({
          ...db.graph,
          truncated: matching.length > selected.length,
          nodes: selected,
          edges: db.graph.edges.filter(
            (edge) =>
              selected.some((node) => node.id === edge.sourceId) &&
              selected.some((node) => node.id === edge.targetId),
          ),
        });
      }
      if (suffix.endsWith('/evidence')) {
        const targetId = suffix.split('/')[3];
        return ok({
          buildId: db.graph.buildId,
          targetType: suffix.includes('/entities/') ? 'ENTITY' : 'RELATION',
          targetId,
          evidence: [evidence],
          assertions: db.assertions.filter(
            (item) =>
              item.subjectEntityId === targetId ||
              item.objectEntityId === targetId ||
              db.graph.edges.find((edge) => edge.id === targetId)?.sourceId ===
                item.subjectEntityId,
          ),
        });
      }
      if (suffix === '/graph/qa') {
        const supported = db.assertions.filter(
          (item) => item.status === 'ACCEPTED' && item.active && item.valid,
        );
        const answered =
          supported.length > 0 && !String(body.question).toLowerCase().includes('unknown');
        return command(
          researchResult('SCIENTIFIC_QA', {
            buildId: db.graph.buildId,
            outcome: answered ? 'ANSWERED' : 'INSUFFICIENT_EVIDENCE',
            ...(answered
              ? {
                  answer:
                    'The fictional sources support a conditional connection between Method A and Observation B.',
                  qualifiers: ['Synthetic evaluation only'],
                  uncertainty:
                    'This result is fictional and must not be used as scientific evidence.',
                }
              : {}),
            citations: answered
              ? [
                  {
                    claimId: supported[0].id,
                    evidenceUnitId: evidence.id,
                    paperId: evidence.paperId,
                    sourceLocation: evidence.sourceLocation,
                  },
                ]
              : [],
          }),
        );
      }
      if (suffix === '/graph/hidden-paths/overview') {
        if (typeof body.maxHops !== 'number' || !Number.isInteger(body.maxHops) || body.maxHops < 1)
          return fail(request, 422, 'VALIDATION_ERROR');
        const eligible = db.assertions.filter(
          (item) => item.status === 'ACCEPTED' && item.active && item.valid,
        );
        const found = eligible.length >= 2 && body.maxHops >= 2;
        return command(
          researchResult('HIDDEN_PATH', {
            buildId: db.graph.buildId,
            outcome: found ? 'PATHS_FOUND' : 'NO_GROUNDED_PATH',
            paths: found
              ? [
                  {
                    rank: body.cursor ? 2 : 1,
                    score: body.cursor ? 0.61 : 0.74,
                    explanation: 'A ranked synthetic overview path with source evidence.',
                    hops: eligible.slice(0, 2).map((item) => ({
                      fromEntityId: item.subjectEntityId,
                      toEntityId: item.objectEntityId,
                      relationType: item.relationType,
                      assertionId: item.id,
                      evidence: item.evidence,
                    })),
                  },
                ]
              : [],
            hasMore: found && !body.cursor,
            nextCursor: found && !body.cursor ? 'synthetic-overview-next' : undefined,
            methodId: 'synthetic-fixture-v1',
          }),
        );
      }
      if (suffix === '/graph/hidden-paths') {
        if (
          typeof body.maxHops !== 'number' ||
          !Number.isInteger(body.maxHops) ||
          body.maxHops < 1 ||
          body.sourceEntityId === body.targetEntityId
        )
          return fail(request, 422, 'VALIDATION_ERROR');
        const eligible = db.assertions.filter(
          (item) => item.status === 'ACCEPTED' && item.active && item.valid,
        );
        const found =
          eligible.length >= 2 &&
          body.sourceEntityId === fixtureId(80) &&
          body.targetEntityId === fixtureId(82) &&
          body.maxHops >= 2;
        return command(
          researchResult('HIDDEN_PATH', {
            buildId: db.graph.buildId,
            outcome: found ? 'PATHS_FOUND' : 'NO_GROUNDED_PATH',
            paths: found
              ? [
                  {
                    rank: body.cursor ? 2 : 1,
                    score: body.cursor ? 0.61 : 0.74,
                    explanation: 'A synthetic two-hop candidate with independent source evidence.',
                    hops: eligible.slice(0, 2).map((item) => ({
                      fromEntityId: item.subjectEntityId,
                      toEntityId: item.objectEntityId,
                      relationType: item.relationType,
                      assertionId: item.id,
                      evidence: item.evidence,
                    })),
                  },
                ]
              : [],
            hasMore: found && !body.cursor,
            nextCursor: found && !body.cursor ? 'synthetic-next' : undefined,
            methodId: 'synthetic-fixture-v1',
          }),
        );
      }
      if (suffix === '/graph/assertions') {
        const status = url.searchParams.get('status');
        const query = url.searchParams.get('query')?.toLowerCase();
        return ok(
          pageOf(
            db.assertions
              .filter(
                (item) =>
                  (!status || item.status === status) &&
                  (!query || item.relationType.includes(query)),
              )
              .map((item) => ({
                assertionId: item.id,
                subjectEntityId: item.subjectEntityId,
                predicate: item.relationType,
                objectEntityId: item.objectEntityId,
                status: item.status,
                valid: item.valid,
                active: item.active,
                qualifiers: item.qualifiers,
                evidence: item.evidence,
              })),
            page,
            size,
          ),
        );
      }
      if (suffix === '/graph/curation-actions') {
        if (!owner) {
          const requestId = crypto.randomUUID();
          db.curationRequests.unshift({
            requestId,
            buildId: db.graph.buildId,
            requestedByMemberId: membership.id,
            requestedByName: membership.userDisplayName ?? db.user!.displayName,
            requestedByEmail: membership.userEmail ?? db.user!.email,
            requestedByRole: membership.role === 'CURATOR' ? 'CURATOR' : 'RESEARCHER',
            actionType: body.actionType as (typeof db.curationRequests)[number]['actionType'],
            targetId: String(body.targetId),
            ...(body.mergeTargetEntityId
              ? { mergeTargetEntityId: String(body.mergeTargetEntityId) }
              : {}),
            reason: String(body.reason),
            context: (body.context ?? {}) as (typeof db.curationRequests)[number]['context'],
            approvalStatus: membership.role === 'CURATOR' ? 'PENDING_OWNER' : 'PENDING_CURATOR',
            applicationStatus: 'RECORDED',
            createdAt: new Date().toISOString(),
          });
          return command({
            actionId: requestId,
            status:
              membership.role === 'CURATOR' ? 'PENDING_OWNER_APPROVAL' : 'PENDING_CURATOR_REVIEW',
          });
        }
        const status = applyCuration(body);
        if (status === 'INVALID_STATE') return fail(request, 409, 'INVALID_STATE_TRANSITION');
        if (status === 'NOT_FOUND') return fail(request, 404, 'RESOURCE_NOT_FOUND');
        if (status === 'INVALID') return fail(request, 422, 'VALIDATION_ERROR');
        return command({ actionId: crypto.randomUUID(), status });
      }
      if (suffix === '/graph/curation-requests' && method === 'GET') {
        if (!owner && membership.role !== 'CURATOR') return fail(request, 403, 'PERMISSION_DENIED');
        const requestStatus = url.searchParams.get('status');
        return ok(
          pageOf(
            db.curationRequests
              .filter((item) =>
                owner
                  ? item.requestedByRole === 'CURATOR' || Boolean(item.curatorReviewedByMemberId)
                  : item.requestedByRole === 'RESEARCHER',
              )
              .filter(
                (item) =>
                  !requestStatus ||
                  requestStatus === 'ALL' ||
                  (requestStatus === 'PENDING'
                    ? item.approvalStatus === (owner ? 'PENDING_OWNER' : 'PENDING_CURATOR')
                    : item.approvalStatus === requestStatus),
              ),
            page,
            size,
          ),
        );
      }
      if (suffix === '/graph/my-curation-requests' && method === 'GET') {
        const requestStatus = url.searchParams.get('status');
        return ok(
          pageOf(
            db.curationRequests.filter(
              (item) =>
                item.requestedByMemberId === membership.id &&
                (!requestStatus ||
                  requestStatus === 'ALL' ||
                  (requestStatus === 'PENDING'
                    ? item.approvalStatus ===
                      (membership.role === 'RESEARCHER' ? 'PENDING_CURATOR' : 'PENDING_OWNER')
                    : item.approvalStatus === requestStatus)),
            ),
            page,
            size,
          ),
        );
      }
      const myCurationRequestMatch = suffix.match(/^\/graph\/my-curation-requests\/([^/]+)$/);
      if (myCurationRequestMatch && method === 'GET') {
        const item = db.curationRequests.find(
          (entry) =>
            entry.requestId === myCurationRequestMatch[1] &&
            entry.requestedByMemberId === membership.id,
        );
        return item ? ok(item) : fail(request, 404, 'RESOURCE_NOT_FOUND');
      }
      const curationRequestMatch = suffix.match(
        /^\/graph\/curation-requests\/([^/]+)(?:\/decision)?$/,
      );
      if (curationRequestMatch) {
        if (!owner && membership.role !== 'CURATOR') return fail(request, 403, 'PERMISSION_DENIED');
        const item = db.curationRequests.find(
          (entry) => entry.requestId === curationRequestMatch[1],
        );
        if (!item) return fail(request, 404, 'RESOURCE_NOT_FOUND');
        if (method === 'GET') return ok(item);
        if (method === 'POST' && suffix.endsWith('/decision')) {
          const expectedStatus = owner ? 'PENDING_OWNER' : 'PENDING_CURATOR';
          if (item.approvalStatus !== expectedStatus)
            return fail(request, 409, 'INVALID_STATE_TRANSITION');
          if (!owner) {
            item.curatorReviewedByMemberId = membership.id;
            item.curatorReviewedByName = membership.userDisplayName ?? db.user!.displayName;
            item.curatorReviewedAt = new Date().toISOString();
            item.curatorReviewReason = typeof body.reason === 'string' ? body.reason : undefined;
            if (body.decision === 'REJECT') {
              item.approvalStatus = 'REJECTED';
              return command({ actionId: item.requestId, status: 'REJECTED' });
            }
            item.approvalStatus = 'PENDING_OWNER';
            return command({ actionId: item.requestId, status: 'PENDING_OWNER_APPROVAL' });
          }
          item.reviewedByMemberId = membership.id;
          item.reviewedByName = membership.userDisplayName ?? db.user!.displayName;
          item.reviewedAt = new Date().toISOString();
          item.reviewReason = typeof body.reason === 'string' ? body.reason : undefined;
          if (body.decision === 'REJECT') {
            item.approvalStatus = 'REJECTED';
            return command({ actionId: item.requestId, status: 'REJECTED' });
          }
          const actionStatus = applyCuration(item as unknown as Record<string, unknown>);
          item.approvalStatus = 'APPROVED';
          item.applicationStatus = actionStatus === 'APPLIED' ? 'APPLIED' : 'FAILED_APPLICATION';
          return command({ actionId: item.requestId, status: item.applicationStatus });
        }
      }
    }
    if (suffix.startsWith('/chat-sessions')) {
      if (!permitted('GRAPH_QA')) return fail(request, 403, 'PERMISSION_DENIED');
      const activeBuild = db.builds.find((item) => item.projectId === projectId && item.active);
      if (!activeBuild) return fail(request, 404, 'ACTIVE_BUILD_NOT_FOUND');
      const parts = suffix.split('/').filter(Boolean);
      if (parts.length === 1 && method === 'GET') {
        return ok(db.chatSessions.filter((item) => item.projectId === projectId));
      }
      if (parts.length === 1 && method === 'POST') {
        const now = new Date().toISOString();
        const session = {
          sessionId: crypto.randomUUID(),
          projectId,
          buildId: activeBuild.id,
          buildNumber: activeBuild.buildNumber,
          title:
            typeof body.title === 'string' && body.title.trim()
              ? body.title.trim()
              : 'New research chat',
          status: 'ACTIVE' as const,
          busy: false,
          readOnly: false,
          messageCount: 0,
          messages: [],
          createdAt: now,
          updatedAt: now,
        };
        db.chatSessions.unshift(session);
        return ok(session, 201);
      }
      const session = db.chatSessions.find(
        (item) => item.projectId === projectId && item.sessionId === parts[1],
      );
      if (!session) return fail(request, 404, 'RESOURCE_NOT_FOUND');
      if (parts.length === 2 && method === 'GET') return ok(session);
      if (parts.length === 2 && method === 'PATCH') {
        if (body.status === 'ARCHIVED') {
          session.status = 'ARCHIVED';
          session.readOnly = true;
        }
        return ok(session);
      }
      if (parts[2] === 'fork' && method === 'POST') {
        const inheritedMessages = session.messages.map((message) => ({
          ...structuredClone(message),
          inherited: true,
        }));
        const forked = {
          ...structuredClone(session),
          sessionId: crypto.randomUUID(),
          buildId: activeBuild.id,
          buildNumber: activeBuild.buildNumber,
          title: `${session.title} (fork)`,
          status: 'ACTIVE' as const,
          readOnly: false,
          messageCount: inheritedMessages.length,
          messages: inheritedMessages,
          forkedFromSessionId: session.sessionId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        db.chatSessions.unshift(forked);
        return ok(forked, 201);
      }
      if (parts[2] === 'messages' && method === 'POST') {
        if (session.buildId !== activeBuild.id) return fail(request, 409, 'BUILD_VERSION_CONFLICT');
        const supported = db.assertions.filter(
          (item) => item.status === 'ACCEPTED' && item.active && item.valid,
        );
        const question = String(body.content ?? '');
        const answerMode = body.mode === 'PROJECT' ? 'PROJECT' : 'GRAPH';
        const answered = supported.length > 0 && !question.toLowerCase().includes('unknown');
        const answer =
          answerMode === 'PROJECT'
            ? `The active build contains ${activeBuild.paperIds.length} Project papers.`
            : 'The fictional sources support a conditional connection between Method A and Observation B.';
        const result = researchResult('SCIENTIFIC_QA', {
          buildId: db.graph.buildId,
          question,
          mode: answerMode,
          generatedAt: new Date().toISOString(),
          outcome: answered ? 'ANSWERED' : 'INSUFFICIENT_EVIDENCE',
          ...(answered
            ? {
                answer,
                qualifiers: ['Synthetic evaluation only'],
                uncertainty:
                  'This result is fictional and must not be used as scientific evidence.',
              }
            : {}),
          citations:
            answered && answerMode === 'GRAPH'
              ? [
                  {
                    claimId: supported[0].id,
                    evidenceUnitId: evidence.id,
                    paperId: evidence.paperId,
                    sourceLocation: evidence.sourceLocation,
                  },
                ]
              : [],
          evidencePaths:
            answered && answerMode === 'GRAPH'
              ? [
                  {
                    claimId: supported[0].id,
                    fromEntityId: supported[0].subjectEntityId,
                    fromEntity: 'Method A',
                    relation: supported[0].relationType,
                    toEntityId: supported[0].objectEntityId,
                    toEntity: 'Observation B',
                    evidence: supported[0].evidence,
                  },
                ]
              : [],
          projectSources:
            answered && answerMode === 'PROJECT' && /paper|build|source/i.test(question)
              ? activeBuild.paperIds.map((paperId) => ({
                  paperId,
                  title:
                    db.papers.find((item) => item.paper.id === paperId)?.paper.title ?? 'Paper',
                }))
              : [],
        });
        const now = new Date().toISOString();
        session.messages.push(
          {
            messageId: crypto.randomUUID(),
            sequence: session.messages.length + 1,
            role: 'USER',
            content: question,
            createdAt: now,
          },
          {
            messageId: crypto.randomUUID(),
            sequence: session.messages.length + 2,
            role: 'ASSISTANT',
            content: answered
              ? answer
              : "I couldn't find enough directly supported evidence in the active graph to answer this confidently.",
            resultId: String(result.resultId),
            result: result as never,
            createdAt: now,
          },
        );
        session.messageCount = session.messages.length;
        session.updatedAt = now;
        if (session.title === 'New research chat') session.title = question;
        return command(session);
      }
    }
    if (suffix.startsWith('/findings')) {
      if (suffix === '/findings' && method === 'POST') {
        if (!scientific || !permitted('FINDING_MANAGE'))
          return fail(request, 403, 'PERMISSION_DENIED');
        if (
          !commandKey ||
          !['SCIENTIFIC_QA', 'HIDDEN_PATH'].includes(String(body.resultType)) ||
          typeof body.resultReferenceId !== 'string' ||
          (body.title !== undefined &&
            (typeof body.title !== 'string' || body.title.length > 300)) ||
          (body.pathRank !== undefined &&
            (!Number.isInteger(body.pathRank) || Number(body.pathRank) < 1)) ||
          Object.keys(body).some(
            (key) => !['resultType', 'resultReferenceId', 'title', 'pathRank'].includes(key),
          )
        )
          return fail(request, 422, 'VALIDATION_ERROR');
        const result = db.researchResults.get(body.resultReferenceId);
        const activeBuild = db.builds.find((item) => item.projectId === projectId && item.active);
        if (
          !result ||
          result.projectId !== projectId ||
          result.resultType !== body.resultType ||
          result.snapshot.buildId !== activeBuild?.id
        )
          return fail(request, 404, 'RESOURCE_NOT_FOUND');
        const selectedSnapshot = structuredClone(result.snapshot);
        if (body.resultType === 'HIDDEN_PATH') {
          if (!Number.isInteger(body.pathRank)) return fail(request, 422, 'VALIDATION_ERROR');
          const resultPaths = Array.isArray(selectedSnapshot.paths)
            ? (selectedSnapshot.paths as { rank?: number }[])
            : [];
          const selectedPath = resultPaths.find(
            (path: { rank?: number }) => path.rank === body.pathRank,
          );
          if (!selectedPath) return fail(request, 404, 'RESOURCE_NOT_FOUND');
          selectedSnapshot.paths = [selectedPath];
          selectedSnapshot.selectedPathRank = body.pathRank;
        } else if (body.pathRank !== undefined) return fail(request, 422, 'VALIDATION_ERROR');
        const previousFinding = db.findings.find(
          (item) =>
            item.projectId === projectId &&
            item.snapshot.resultId === body.resultReferenceId &&
            item.snapshot.selectedPathRank === selectedSnapshot.selectedPathRank,
        );
        if (previousFinding)
          return previousFinding.title === body.title
            ? command(previousFinding, 201)
            : fail(request, 409, 'IDEMPOTENCY_CONFLICT');
        const finding: Finding = {
          findingId: crypto.randomUUID(),
          projectId,
          resultType: result.resultType,
          ...(typeof body.title === 'string' ? { title: body.title } : {}),
          snapshot: selectedSnapshot,
          currentValidity: 'UNABLE_TO_VERIFY',
          createdAt: new Date().toISOString(),
        };
        db.findings.unshift(finding);
        return command(finding, 201);
      }
      if (!permitted('FINDING_VIEW')) return fail(request, 403, 'PERMISSION_DENIED');
      const items = structuredClone(db.findings).filter((item) => item.projectId === projectId);
      const support = db.assertions.find((item) => item.id === fixtureId(110));
      const originalFinding = items.find((item) => item.findingId === fixtureId(130));
      if (originalFinding && (!support?.active || !support.valid || support.status !== 'ACCEPTED'))
        originalFinding.currentValidity = 'NO_LONGER_SUPPORTED';
      for (const finding of items.filter((item) => typeof item.snapshot.resultId === 'string')) {
        const references = [
          ...JSON.stringify(finding.snapshot).matchAll(/"(?:claimId|assertionId)":"([^"]+)"/g),
        ].map((match) => match[1]);
        finding.currentValidity =
          finding.snapshot.buildId !== db.graph.buildId
            ? 'UNABLE_TO_VERIFY'
            : references.every((id) =>
                  db.assertions.some(
                    (item) =>
                      item.id === id && item.active && item.valid && item.status === 'ACCEPTED',
                  ),
                )
              ? 'STILL_SUPPORTED'
              : 'NO_LONGER_SUPPORTED';
        finding.validityCheckedAt = new Date().toISOString();
      }
      if (suffix === '/findings') return ok(pageOf(items, page, size));
      const finding = items.find((item) => item.findingId === suffix.split('/')[2]);
      return finding ? ok(finding) : fail(request, 404, 'RESOURCE_NOT_FOUND');
    }
    return fail(request, 404, 'RESOURCE_NOT_FOUND');
  }),
];
