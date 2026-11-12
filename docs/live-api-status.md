# Live API integration status

Reviewed on 12 November 2026 against frontend `07d4b52` plus the current FE changes, backend `3fc8ba9` and Harness `0f1b0a4` / HTTP contract `2.5.0-draft`.

Status: **PARTIAL**. All **35 operations** published by the running backend were called. This establishes endpoint reachability and the outcomes below; it does not establish successful acceptance of all 35 features. The current `localhost:8080` process is Core. Gateway deployment acceptance remains separate.

Only frontend source, tests, configuration and documentation were edited. Backend source and Harness files were unchanged during this integration work. The existing backend was started with its local configuration and applied its own pending membership migration. Frontend `.env.local` now selects port 8080 with mocking disabled; this file is ignored.

## What works against the running backend

| Area                                               | Published operations | Verified outcome                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------- | -------------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication                                     |                    9 | Login, cookie refresh/rotation and current-session logout succeed. Invalid registration/OTP/Google inputs are rejected. Logout-all without bearer authentication is rejected; other devices are not revoked by the probe.                                                                                                           |
| Project and Domain catalog                         |                   11 | Private Draft creation, idempotent replay, conflicting-key rejection, list/detail, metadata update, recycle, recorded-state Draft restore and permanent-delete acceptance succeed over HTTP. Domain read succeeds but returns an empty catalog. Activation/archive/unarchive are verified only for rejection from an unready Draft. |
| Invitations, membership, permissions and ownership |                   13 | Owner member list, permission catalog and invitation list succeed. Invalid invitation tokens, missing records and protected Owner mutations are rejected. Successful multi-user changes remain unverified.                                                                                                                          |
| Admin account mutations                            |                    2 | Status change and soft delete are denied to the Researcher account, targeting nonexistent IDs. Successful Admin operations remain unverified.                                                                                                                                                                                       |

There are **14 distinct operations with successful responses** and **21 with negative-path verification only** in this run. The typed FE clients now cover the 35 published operations, including the previously missing ownership-transfer acceptance method. Transfer UI remains closed because `WF11` and `MSR-MEM-RECOVERY-01` leave the old Owner's resulting role unresolved. Adding the HTTP consumer does not resolve that product decision.

The probe uses invalid registration/OTP bodies and synthetic invalid Google credentials. It does not send emails, link a Google identity, create users, alter existing Projects/members, or delete accounts. Its only created Project uses a unique test name; recycle and permanent-delete cleanup were accepted. Purged-record retention is left to backend policy.

## Issues requiring backend or environment work

| Issue                              | Observed evidence                                                                                                     | Effect / owner                                                                                                                                                                               |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Command CORS                       | Preflight permits `Authorization`, `Content-Type`, `X-Correlation-ID`, but omits `Idempotency-Key`.                   | Browser Project creation and invitations cannot complete. BE-CORE must allow the declared header in local Core CORS; BE-PAPER must also verify Gateway CORS. FE retains the required header. |
| Profile provider absent            | Authenticated `GET` and `PATCH /api/v1/users/me` return `500 INTERNAL_ERROR`; no controller exists.                   | Profile refresh/update cannot pass real integration. BE-CORE.                                                                                                                                |
| Admin account-list provider absent | `GET /api/v1/admin/users` returns `500 INTERNAL_ERROR`, including for a Researcher that should receive a safe denial. | Admin list cannot be integrated; missing-route handling is also unsafe for normal operation. BE-CORE.                                                                                        |
| Domain test data missing           | `GET /api/v1/research-domains` returns an empty array.                                                                | No valid Domain can be selected for activation. Publish approved catalog data through the owning backend process; FE does not fabricate or insert it. BE-CORE / catalog owner.               |
| Registration contract drift        | Runtime schema requires password minimum 12 and allows display name maximum 200; Harness declares 8 and 100.          | FE retains the approved constraints. BE-CORE / Harness owner must reconcile.                                                                                                                 |
| Gateway runtime absent             | The checked-out `gateway-service` has only its README; the running port is Core.                                      | Successful local Core checks do not close the Gateway portion of C1. BE-PAPER.                                                                                                               |
| Scientific providers absent        | No Paper, graph, job, curation or finding controllers are published in this backend.                                  | Existing FE clients/UI await actual providers. BE-PAPER / BE-AI.                                                                                                                             |

No frontend proxy, mock fallback, removed idempotency header, guessed Domain, or fake success was introduced to make these checks pass.

## Browser evidence

The real Chromium Auth smoke test passes: password login, private Project list, cookie restoration after full reload, current-session logout and refresh rejection after logout. Requests use the configured backend origin, MSW/service workers are disabled, and no access token is persisted to browser storage.

The opt-in Project browser workflow confirms that an actual creation attempt blocked by CORS shows a safe network error and retains the user's Draft input, then fails the command CORS acceptance check above. Successful browser creation/edit/member/recycle/restore have **not** passed. Successful Node HTTP mutations do not bypass this failed browser acceptance gate.

Google success requires an authorized provider session and client/origin configuration. OTP success requires inbox interaction. Multi-user collaboration needs a second verified test account. Successful Admin mutations need a dedicated Admin and disposable target accounts. These are outstanding acceptance cases, even when their rejection paths pass.

The user confirmed that a second verified Researcher account is not available for this run. No collaborator or recipient account was created or impersonated to fill that gap.

## Frontend verification

- `npm ci`: passed; 405 packages installed, zero reported vulnerabilities.
- `npm run format:check`, `npm run lint`, `npm run typecheck`: passed.
- `npm run test:unit -- --coverage`: **142/142 tests passed across 8 files**, no pending tests. Lines 89.68%, branches 86.21%, functions 85.78%, statements 89.38%. Added/modified executable locations intersecting LCOV: 4/4 lines and 5/5 branches covered. Coverage thresholds and exclusions were unchanged.
- `npm run test:e2e -- --workers=2`: **12/12 mocked Chromium journeys passed**, no retries.
- Opt-in `npm run test:e2e:live`: **1 passed, 1 failed**. Auth succeeds; the Project acceptance test reports the missing command header allowance after verifying safe failure feedback and retained input.
- `npm run verify:api:live`: **35/35 published operations reached**, six failed provider/readiness/contract/CORS checks; exits 1 with `PARTIAL` status. Profile GET/PATCH and Admin-list failures account for three of those checks.
- `npm run build` and `npm audit --audit-level=moderate`: passed, zero reported vulnerabilities. The existing shared UI chunk size warning remains (about 877 kB minified / 290 kB gzip).
- Diff whitespace checks pass. A targeted scan found no local credentials in changed files or the production bundle; mock fixtures and the diagnostic probe are absent from that bundle. This is not a substitute for release SAST/DAST or image approval.

Raw unit/HTTP/quality evidence is ignored under `artifacts/live-api-verification/` and `coverage/`. The real browser failure is retained as a failing acceptance condition, with no relaxation of its assertion or automatic retry. No commit, Harness status change or backend source edit was made.

## Repeat verification

Use the instructions in [live browser verification](live-browser-verification.md). Both tools can load dedicated credentials from ignored `.env.integration.local`; process environment settings take precedence. Keep credentials out of commands, reports and Git.

```powershell
$env:FE_LIVE_GATEWAY_URL = 'http://localhost:8080'
npm.cmd run test:e2e:live

# Opt in only in an isolated environment: creates and cleans up its own test Project.
$env:FE_LIVE_PROJECT_MUTATIONS = 'true'
npm.cmd run test:e2e:live
npm.cmd run verify:api:live
```

The HTTP probe exits nonzero while provider/readiness/contract/CORS checks fail. Its sanitized report is ignored at `artifacts/live-api-verification/api-probe.json`; it stores no credentials, account details, response bodies or invitation tokens. It uses local Swagger only to inventory the running providers; Harness remains the contract authority. If local API documentation is disabled, the probe reports an environment failure rather than enabling it or changing the backend.

Trace: `F01/F02/F03/F10/F24`, `WF01/WF04/WF11`, `AUTH-06/AUTH-07/AUTH-10`, `PRJ-04/PRJ-06/PRJ-09`, `MEM-04/MEM-06/MEM-07`, `acceptOwnershipTransfer`, and checkpoint `C1` preparation. No Harness task status was changed.
