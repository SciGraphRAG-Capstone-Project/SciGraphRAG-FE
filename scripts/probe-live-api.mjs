import { randomUUID } from 'node:crypto';
import console from 'node:console';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import process, { loadEnvFile } from 'node:process';
import { URL } from 'node:url';

if (existsSync('.env.integration.local')) loadEnvFile('.env.integration.local');
const { FE_LIVE_GATEWAY_URL, FE_LIVE_EMAIL, FE_LIVE_PASSWORD } = process.env;
if (!FE_LIVE_GATEWAY_URL || !FE_LIVE_EMAIL || !FE_LIVE_PASSWORD)
  throw new Error('Set the backend origin and dedicated Researcher credentials in local settings.');
if (process.env.FE_LIVE_PROJECT_MUTATIONS !== 'true')
  throw new Error('Set FE_LIVE_PROJECT_MUTATIONS=true to permit disposable Project verification.');
const origin = new URL(FE_LIVE_GATEWAY_URL);
if (
  !['http:', 'https:'].includes(origin.protocol) ||
  origin.username ||
  origin.password ||
  origin.pathname !== '/' ||
  origin.search ||
  origin.hash
)
  throw new Error('The backend setting must be an HTTP(S) origin without credentials or a path.');

const report = {
  checkedAt: new Date().toISOString(),
  environment: 'Opt-in live HTTP diagnostics; browser CORS acceptance is verified separately.',
  operations: [],
  checks: [],
  limitations: [
    'Rejected requests establish negative-path coverage, not successful feature acceptance.',
    'No emails are sent, no Google identity is linked, and no existing Project or member is changed.',
    'Successful collaboration requires a second verified account and approved transfer policy.',
    'Admin reads and identifier-based mutations are tested for Researcher denial with nonexistent target IDs.',
    'Domain creation uses an invalid body to avoid writing a global catalog that cannot be deleted.',
  ],
};
const cookies = new Map();
let available = [];
let token;
let createdProject;
let projectName;
const check = (name, passed, detail) =>
  report.checks.push({ name, passed, ...(detail && { detail }) });

async function call(method, path, template, expected, { body, headers = {}, bearer = true } = {}) {
  const multipart = body instanceof globalThis.FormData;
  const response = await globalThis.fetch(new URL(path, origin), {
    method,
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(20000),
    headers: {
      Origin: 'http://localhost:5173',
      'X-Correlation-ID': randomUUID(),
      ...(body && !multipart && { 'Content-Type': 'application/json' }),
      ...(bearer && token && { Authorization: `Bearer ${token}` }),
      ...(path.startsWith('/api/v1/auth/') &&
        cookies.size && {
          Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        }),
      ...headers,
    },
    ...(body && { body: multipart ? body : JSON.stringify(body) }),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    const separator = pair.indexOf('=');
    cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
  let json;
  try {
    json = await response.json();
  } catch {
    // 204 and CORS preflight responses intentionally have no JSON body.
  }
  const passed = expected.includes(response.status);
  const correlationId = json?.correlationId ?? response.headers.get('x-correlation-id');
  report.operations.push({
    method,
    path: template,
    status: response.status,
    expected,
    passed,
    outcome: response.ok ? 'accepted' : 'rejected',
    ...(typeof json?.errorCode === 'string' && /^[A-Z_]+$/.test(json.errorCode)
      ? { errorCode: json.errorCode }
      : {}),
    ...(typeof correlationId === 'string' && /^[0-9a-f-]{36}$/i.test(correlationId)
      ? { correlationId }
      : {}),
  });
  return { response, json, passed };
}

try {
  const schemaResponse = await globalThis.fetch(new URL('/v3/api-docs/core', origin), {
    signal: globalThis.AbortSignal.timeout(10000),
  });
  if (!schemaResponse.ok) throw new Error('Local API documentation is unavailable.');
  const schema = await schemaResponse.json();
  available = Object.entries(schema.paths).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method))
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
  if (!available.length) throw new Error('The Gateway published no Core API operations.');
  report.availableOperations = available.length;
  check(
    'Registration constraints match the approved HTTP contract',
    schema.components?.schemas?.RegisterRequest?.properties?.password?.minLength === 8 &&
      schema.components?.schemas?.RegisterRequest?.properties?.displayName?.maxLength === 100,
    'Harness requires password minimum 8 and display-name maximum 100.',
  );
  const login = await call('POST', '/api/v1/auth/login', '/api/v1/auth/login', [200], {
    body: { email: FE_LIVE_EMAIL, password: FE_LIVE_PASSWORD },
    bearer: false,
  });
  token = login.json?.data?.accessToken;
  if (!token || login.json?.data?.user?.systemRole !== 'RESEARCHER')
    throw new Error('A dedicated, active Researcher login is required for safe diagnostics.');
  const refreshed = await call(
    'POST',
    '/api/v1/auth/token/refresh',
    '/api/v1/auth/token/refresh',
    [200],
    { bearer: false },
  );
  token = refreshed.json?.data?.accessToken ?? token;

  for (const action of ['register', 'email-verifications/confirm', 'email-verifications/resend'])
    await call('POST', `/api/v1/auth/${action}`, `/api/v1/auth/${action}`, [422], {
      body: {},
      bearer: false,
    });
  for (const action of ['google', 'google/link'])
    await call('POST', `/api/v1/auth/${action}`, `/api/v1/auth/${action}`, [401], {
      body: { idToken: 'invalid-live-probe' },
      bearer: action.endsWith('/link'),
    });
  // Invalid bodies exercise validation without sending email or changing credentials.
  for (const action of ['password-reset/request', 'password-reset/confirm', 'password/change'])
    await call('POST', `/api/v1/auth/${action}`, `/api/v1/auth/${action}`, [422], {
      body: {},
      bearer: action === 'password/change',
    });

  const domains = await call('GET', '/api/v1/research-domains', '/api/v1/research-domains', [200]);
  const flatten = (values) => values.flatMap((value) => [value, ...flatten(value.children ?? [])]);
  const domain = flatten(domains.json?.data ?? []).find((value) => value.status === 'ACTIVE');
  check('Activation has an active catalog Domain', Boolean(domain));
  await call('GET', '/api/v1/users/me', '/api/v1/users/me', [200]);
  await call('PATCH', '/api/v1/users/me', '/api/v1/users/me', [200], {
    body: { displayName: login.json.data.user.displayName },
  });
  await call('GET', '/api/v1/admin/users', '/api/v1/admin/users', [403]);
  await call('GET', '/api/v1/admin/users/deleted', '/api/v1/admin/users/deleted', [403]);
  const absentUser = randomUUID();
  await call(
    'PATCH',
    `/api/v1/admin/users/${absentUser}/status`,
    '/api/v1/admin/users/{userId}/status',
    [403],
    {
      body: { status: 'ACTIVE', reason: 'Researcher denial verification' },
    },
  );
  await call('DELETE', `/api/v1/admin/users/${absentUser}`, '/api/v1/admin/users/{userId}', [403]);

  const absentDomain = randomUUID();
  const adminDomains = '/api/v1/admin/research-domains';
  const domainRoot = `${adminDomains}/${absentDomain}`;
  const domainTemplate = `${adminDomains}/{domainId}`;
  const releaseRoot = `${domainRoot}/ontology/fe-probe`;
  const releaseTemplate = `${domainTemplate}/ontology/{releaseVersion}`;
  const domainInput = { code: 'FE_PROBE', name: 'Diagnostic only', displayOrder: 0 };
  const releaseInput = { releaseVersion: 'fe-probe', entityTypes: [], relationTypes: [] };
  // A valid create could leave permanent global catalog data if authorization regressed.
  await call('POST', adminDomains, adminDomains, [422], {
    body: { ...domainInput, code: '', status: 'DRAFT' },
    headers: { 'Idempotency-Key': randomUUID() },
  });
  for (const [method, path, template, body] of [
    ['GET', adminDomains, adminDomains],
    ['PATCH', domainRoot, domainTemplate, domainInput],
    ['PATCH', `${domainRoot}/status`, `${domainTemplate}/status`, { status: 'INACTIVE' }],
    ['GET', `${domainRoot}/ontology`, `${domainTemplate}/ontology`],
    ['GET', `${domainRoot}/ontology/releases`, `${domainTemplate}/ontology/releases`],
    [
      'POST',
      `${domainRoot}/ontology/releases`,
      `${domainTemplate}/ontology/releases`,
      releaseInput,
    ],
    ['PUT', releaseRoot, releaseTemplate, releaseInput],
    ['DELETE', releaseRoot, releaseTemplate],
    ['POST', `${releaseRoot}/publish`, `${releaseTemplate}/publish`],
    ['PATCH', `${releaseRoot}/status`, `${releaseTemplate}/status`, { status: 'INACTIVE' }],
    ['POST', `/api/v1/admin/users/${absentUser}/restore`, '/api/v1/admin/users/{userId}/restore'],
    ['GET', '/api/v1/admin/audit-events', '/api/v1/admin/audit-events'],
  ])
    await call(method, path, template, [403], {
      body,
      ...(method === 'POST' &&
        path.endsWith('/ontology/releases') && {
          headers: { 'Idempotency-Key': randomUUID() },
        }),
    });

  const preflight = await call('OPTIONS', '/api/v1/projects', '/api/v1/projects', [200], {
    bearer: false,
    headers: {
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers':
        'authorization,content-type,idempotency-key,x-correlation-id',
    },
  });
  const allowed =
    preflight.response.headers.get('access-control-allow-headers')?.toLowerCase() ?? '';
  check(
    'Browser commands allow Idempotency-Key',
    ['authorization', 'content-type', 'idempotency-key', 'x-correlation-id'].every((header) =>
      allowed.split(/\s*,\s*/).includes(header),
    ),
  );
  check(
    'Command CORS preserves the exact trusted origin and credentials',
    preflight.response.headers.get('access-control-allow-origin') === 'http://localhost:5173' &&
      preflight.response.headers.get('access-control-allow-credentials') === 'true',
  );
  const untrustedPreflight = await call('OPTIONS', '/api/v1/projects', '/api/v1/projects', [403], {
    bearer: false,
    headers: {
      Origin: 'http://127.0.0.1:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers':
        'authorization,content-type,idempotency-key,x-correlation-id',
    },
  });
  check(
    'Unapproved command origins are not granted credentialed CORS',
    !untrustedPreflight.response.headers.has('access-control-allow-origin'),
  );
  await call('GET', '/api/v1/projects?page=0&size=20', '/api/v1/projects', [200]);
  projectName = `FE API verification ${randomUUID()}`;
  const payload = { name: projectName };
  const headers = { 'Idempotency-Key': randomUUID() };
  const created = await call('POST', '/api/v1/projects', '/api/v1/projects', [201], {
    body: payload,
    headers,
  });
  if (!created.passed || !created.json?.data?.id)
    throw new Error('Disposable Project creation failed.');
  createdProject = created.json.data.id;
  check(
    'Creation returns a Draft with a sole Owner',
    created.json.data.status === 'DRAFT' && created.json.data.currentMembership.role === 'OWNER',
  );
  const replay = await call('POST', '/api/v1/projects', '/api/v1/projects', [201], {
    body: payload,
    headers,
  });
  check('Idempotent replay returns the same Project', replay.json?.data?.id === createdProject);
  await call('POST', '/api/v1/projects', '/api/v1/projects', [409], {
    body: { name: `${projectName} changed` },
    headers,
  });
  const root = `/api/v1/projects/${createdProject}`;
  const template = '/api/v1/projects/{projectId}';
  await call('GET', root, template, [200]);
  await call('PATCH', root, template, [200], {
    body: { description: 'Disposable frontend API verification' },
  });
  for (const child of ['members', 'permissions', 'invitations'])
    await call('GET', `${root}/${child}`, `${template}/${child}`, [200]);
  for (const child of ['papers/import', 'paper-searches'])
    await call('POST', `${root}/${child}`, `${template}/${child}`, [422], {
      body: {},
      headers: { 'Idempotency-Key': randomUUID() },
    });
  await call('POST', `${root}/papers/upload`, `${template}/papers/upload`, [400], {
    body: new globalThis.FormData(),
    headers: { 'Idempotency-Key': randomUUID() },
  });
  const memberId = created.json.data.currentMembership.id;
  await call('PATCH', `${root}/members/${memberId}`, `${template}/members/{memberId}`, [409], {
    body: { role: 'CURATOR' },
  });
  await call(
    'PUT',
    `${root}/members/${memberId}/permission-overrides`,
    `${template}/members/{memberId}/permission-overrides`,
    [409],
    {
      body: {
        overrides: [
          {
            permissionCode: 'PROJECT_VIEW',
            effect: 'DENY',
            reason: 'Protected Owner denial verification',
          },
        ],
      },
    },
  );
  await call('DELETE', `${root}/members/${memberId}`, `${template}/members/{memberId}`, [409]);
  await call('DELETE', `${root}/members/me`, `${template}/members/me`, [409]);
  await call('POST', `${root}/invitations`, `${template}/invitations`, [422], {
    body: { email: 'invalid', role: 'RESEARCHER' },
    headers: { 'Idempotency-Key': randomUUID() },
  });
  await call(
    'DELETE',
    `${root}/invitations/${randomUUID()}`,
    `${template}/invitations/{invitationId}`,
    [404],
  );
  const absentInvitation = randomUUID().replaceAll('-', '');
  for (const action of ['accept', 'decline'])
    await call(
      'POST',
      `/api/v1/project-invitations/${absentInvitation}/${action}`,
      `/api/v1/project-invitations/{invitationToken}/${action}`,
      [409],
    );
  await call('POST', `${root}/ownership-transfers`, `${template}/ownership-transfers`, [409], {
    body: { targetMemberId: memberId },
  });
  await call(
    'POST',
    `/api/v1/ownership-transfers/${randomUUID()}/accept`,
    '/api/v1/ownership-transfers/{transferId}/accept',
    [404],
  );

  // A missing Domain must not be replaced by a fabricated catalog entry.
  await call('POST', `${root}/activate`, `${template}/activate`, [409]);
  await call('POST', `${root}/restore`, `${template}/restore`, [409]);
  if (domain) {
    await call('PATCH', root, template, [200], { body: { researchDomainId: domain.id } });
    await call('POST', `${root}/activate`, `${template}/activate`, [200]);
    await call('POST', `${root}/archive`, `${template}/archive`, [200]);
    await call('POST', `${root}/unarchive`, `${template}/unarchive`, [200]);
  } else {
    await call('POST', `${root}/archive`, `${template}/archive`, [409]);
    await call('POST', `${root}/unarchive`, `${template}/unarchive`, [409]);
  }
  await call('DELETE', root, template, [200]);
  const restored = await call('POST', `${root}/restore`, `${template}/restore`, [200]);
  check(
    'Restoration uses the recorded lifecycle state',
    restored.json?.data?.status === (domain ? 'ACTIVE' : 'DRAFT'),
  );
} catch {
  check(
    'Diagnostics completed',
    false,
    'An environment, login, transport or response-shape failure interrupted the probe. No sensitive error payload is retained.',
  );
} finally {
  if (createdProject && token) {
    try {
      const path = `/api/v1/projects/${createdProject}`;
      const current = await call('GET', path, '/api/v1/projects/{projectId}', [200]);
      if (current.json?.data?.name === projectName) {
        if (current.json.data.status !== 'RECYCLE_BIN')
          await call('DELETE', path, '/api/v1/projects/{projectId}', [200]);
        const cleanup = await call(
          'DELETE',
          `${path}/permanent-delete`,
          '/api/v1/projects/{projectId}/permanent-delete',
          [204],
        );
        check('Disposable Project cleanup accepted', cleanup.passed);
      } else
        check(
          'Disposable Project cleanup accepted',
          false,
          'The Project identity could not be verified; cleanup did not mutate it.',
        );
    } catch {
      check('Disposable Project cleanup accepted', false, 'Cleanup could not be confirmed.');
    }
  }
  if (token) {
    try {
      // Missing bearer deliberately verifies denial without revoking other devices.
      await call('POST', '/api/v1/auth/logout-all', '/api/v1/auth/logout-all', [401], {
        bearer: false,
      });
    } catch {
      check('Logout-all denial verified', false, 'The session endpoint was unreachable.');
    }
    try {
      await call('POST', '/api/v1/auth/logout', '/api/v1/auth/logout', [200], { bearer: false });
      await call('POST', '/api/v1/auth/token/refresh', '/api/v1/auth/token/refresh', [401], {
        bearer: false,
      });
    } catch {
      check(
        'Diagnostic session cleanup verified',
        false,
        'The session endpoints were unreachable.',
      );
    }
  }
  const unique = new Set(
    report.operations
      .filter(({ method }) => method !== 'OPTIONS')
      .map(({ method, path }) => `${method} ${path}`),
  );
  report.unprobedOperations = available.filter((operation) => !unique.has(operation));
  check(
    'All published operations have an HTTP observation',
    available.length > 0 && report.unprobedOperations.length === 0,
  );
  const failures =
    report.operations.filter(({ passed }) => !passed).length +
    report.checks.filter(({ passed }) => !passed).length;
  report.summary = {
    reachedImplementedOperations: available.filter((operation) => unique.has(operation)).length,
    availableOperations: available.length,
    failedChecks: failures,
    acceptance: failures ? 'PARTIAL' : 'PROBE_PASSED_NOT_FULL_ACCEPTANCE',
  };
  await mkdir('artifacts/live-api-verification', { recursive: true });
  await writeFile(
    'artifacts/live-api-verification/api-probe.json',
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(JSON.stringify(report.summary));
  console.log('Sanitized evidence: artifacts/live-api-verification/api-probe.json');
  process.exitCode = failures ? 1 : 0;
}
