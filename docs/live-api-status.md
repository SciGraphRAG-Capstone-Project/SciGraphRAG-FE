# Live API integration status

**20 November runtime verification:** Docker services are healthy and current Core starts successfully. All **55/55 published operations** received HTTP observations; **29 additional Harness public operations return 404**. Real login/Draft browser tests pass **2/2**, and successful password/account/catalog workflows were exercised with isolated fixtures. Draft ontology editing, member removal, member leave and ownership-transfer acceptance have confirmed BE defects. See [the current verification report](live-api-verification-2026-11-20.md) for reproductions and the complete operation inventory. Earlier results below remain dated.

Current verification, **17 November 2026**: backend `7ef51fa`, Harness `4a4c9de` / contract `2.5.1-draft`. All **48/48 published Core operations** have safe HTTP observations. Exact-origin credentialed command CORS is resolved, and real Auth/Draft browser journeys pass **2/2**. The diagnostic still exits **1 / PARTIAL** for Profile GET/PATCH, registration constraints and the empty active Domain catalog. Google investigation is deferred; Gateway/scientific providers remain outstanding. See [the current report](pull-alignment-2026-11-17.md). Dated CORS failures below are historical.

Latest Auth/Profile review, **16 November 2026**: local password login/refresh/logout and a separate two-session logout-all check pass (17/17 checks, unused local fixture, no remaining fixture sessions). The user reports successful Google sign-in; automation still observed a Google button origin rejection, so Google-specific acceptance remains qualified. Profile GET/PATCH are absent, command CORS omits `Idempotency-Key`, and Register validation differs from Harness. See [the current BE handoff](backend-handoff-2026-11-16.md) for evidence and requested actions. Earlier counts/results below remain dated.

Harness update on 16 November: `6443614` now declares the 12 Admin operations previously described below as additional, resolving `MSR-ADMIN-01`. The current count is 79 public operations, 48 published by Core and 31 absent. FE adds the approved Admin UI; see [implementation and provider limits](admin-ui-implementation.md). The 15 November runtime observations below are historical and are not live acceptance of the new writes.

A 16 November read-only browser check of the new FE screens passed: Admin Domain, Audit and User GET requests each returned 200, the screens displayed no alerts, refresh-cookie navigation worked and logout returned 200. No catalog/account write was attempted; traces, screenshots and browser authentication snapshots were disabled. Write journeys are covered by fictional mocks and still require dedicated live acceptance.

The full HTTP inventory below was reviewed on 12 November 2026 against frontend `07d4b52` plus the then-current FE changes, backend `3fc8ba9` and Harness `0f1b0a4` / HTTP contract `2.5.0-draft`. A focused CORS correction and browser recheck followed on 15 November.

## Latest 15 November backend pull: `2d52a38`

The newest ignored env was applied, including `CORE_LOCAL_API_ORIGIN=http://localhost:8080`. Compose configuration/start passed with healthy persistent services and successful `s3-init`. Core was rebuilt/restarted with the parsed env; its Flyway runner applied both new migrations through `202611102000`, and the three enabled workflow fixtures were created. No backend source, Harness file or existing business record was manually edited. MailHog remains absent from this Compose file.

At the time of this 15 November check, 36 published paths matched the then-current 67-operation contract and 12 Admin paths awaited approval. Harness `6443614` now declares those Admin paths: all **48** published operations match paths among **79** public operations, with **31** providers still absent. The inventory is not successful acceptance of every route; the Admin decision is now resolved.

Admin user listing is resolved: Admin pagination/status-filter requests return **200** with the existing FE page shape; Researcher calls return **403 `ADMIN_REQUIRED`**. A real Admin browser check passed login, table rendering without alerts, ACTIVE filtering and reload with refresh/list 200. Admin Audit and Domain reads return 200 for Admin and 403 for Researcher. No account was suspended/deleted/restored and no catalog was changed. Admin plus all three workflow fixtures log in successfully; the workflow labels do not assign Project roles.

With FE `localhost:5173`, a browser calling `127.0.0.1:8080` gets login **200** but refresh **401**, with no stored/sent refresh cookie. Using the same backend via `localhost:8080` gets login/refresh **200** and preserves the Strict cookie. The user selected **`http://localhost:8080` for FE**; the backend bind address and cookie policy remain unchanged. The existing live Auth test passed **1/1** on this new baseline. All probe sessions were logged out; browser snapshots and stored authentication state were disabled.

Remaining observations: Project preflight still omits `Idempotency-Key`; Google `/gsi/button` still returns **403 `GOOGLE_ORIGIN_NOT_ALLOWED`**; Profile GET still returns **500 `INTERNAL_ERROR`**; Domain reads still return an empty catalog; registration constraints remain 12/200. Full quality suites, account-changing Admin acceptance, multi-user membership and the full scientific workflows were not rerun. See [current backend issues](backend-issues-affecting-frontend.md).

## Earlier 15 November env reload and requested rollback on `3fc8ba9`

The supplied backend env was applied and all 59 settings were verified without printing their values. Backend `.env` and FE `.env.local` remain ignored. The Google client ID already matched the supplied value. No backend secret was copied into FE configuration.

The two previously modified backend CORS files were backed up and rolled back at the user's request; backend tracked source is clean. Compose configuration and build/start passed, with the rebuilt LocalStack image deployed. PostgreSQL, RabbitMQ and LocalStack are healthy and `s3-init` exited 0. Persistent volumes were retained. Core was started separately with the parsed env, started on port 8080 and created the enabled Admin seed. The workflow-seed implementation and MailHog service shown in the teammate's screenshots are absent from this checkout.

The selected real Auth browser test passed **1/1**: login, reload/cookie restoration and current-session logout. The unchanged `SecurityFilterChainTest` passed **6/6**, with formatting checks. The first browser invocation lacked the required `FE_LIVE_GATEWAY_URL` and stopped before running tests; the repeat supplied `http://localhost:8080` and passed. No full quality suite or new Draft browser journey was repeated after rollback.

Command CORS is **blocked again**: Project preflight returns 200 but its allowed-header list omits `Idempotency-Key`. Auth preflight permits credentials and the unapproved `127.0.0.1:5173` origin returns 403. Google SDK/style load, but `/gsi/button` still returns **403 `GOOGLE_ORIGIN_NOT_ALLOWED`**. Profile and Admin-list reads still return 500; the Domain catalog is still empty. See [the current backend handoff](backend-issues-affecting-frontend.md) for details. The successful Draft results below describe the earlier corrected runtime.

## Earlier 15 November CORS correction

With the user's explicit authorization, Core's `AuthCorsConfiguration` temporarily allowed the Harness-required `Idempotency-Key` header. This was the only backend production change; `SecurityFilterChainTest` added trusted-header and unapproved-header regressions and strengthened the unapproved-origin case. Origins, credentials, methods and the database schema were unchanged. The new trusted-header test failed before the fix and passed afterward. Both changed files were subsequently rolled back as recorded above.

Both Core Maven gates pass (`verify -DskipITs` and full `verify`): **145 unit tests and 13 integration tests**, no failures or skips. Spotless, ArchUnit and JaCoCo gates pass; the CORS configuration has **7/7 executable lines covered**. Actual Project preflight returns 200 with credentialed CORS and the required header; unapproved origins and headers return 403.

Real Chromium verification now passes **2/2 journeys**, without retries or mocks: Auth login, cookie restoration and logout; and a unique Draft's creation, metadata edit, member/permission/invitation reads, recycle and Draft restore. Cleanup recycles and permanently deletes only that test's own Project. The live test explicitly asserts the expected Draft lifecycle notice, successful membership reads and absence of additional alerts. No frontend production behavior was changed for this correction.

The FE regression check also passes clean install (zero audit findings), formatting, lint, typecheck, **152/152 unit/component tests**, coverage gates and production build. Coverage remains **89.71% lines, 86.50% branches, 85.97% functions and 89.48% statements**. The default mocked browser run used 12 workers and finished 11/12: the Researcher/Curator case timed out while the lazy screen was loading. The complete unchanged suite then passed **12/12 with `--workers=2`**, without retries or assertion/timeout changes. This records a concurrency-sensitive test timeout, not an unconditional pass of the default command. The existing shared UI bundle-size warning remains. Local quality logs are ignored under `artifacts/cors-verification/`.

Overall integration remains **PARTIAL**: command CORS after rollback, Google authorization, Gateway deployment, missing providers, the empty Domain catalog and successful multi-user scenarios remain outstanding. The full 35-operation HTTP inventory was not repeated on 15 November. The sections below preserve the 12 November evidence.

## 12 November HTTP inventory

Status: **PARTIAL**. All **35 operations** published by the running backend were called. This establishes endpoint reachability and the outcomes below; it does not establish successful acceptance of all 35 features. The current `localhost:8080` process is Core. Gateway deployment acceptance remains separate.

During the 12 November integration, only frontend source, tests, configuration and documentation were edited. Backend source and Harness files were unchanged during that work. The existing backend was started with its local configuration and applied its own pending membership migration. Frontend `.env.local` selects port 8080 with mocking disabled; this file is ignored.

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

| Issue                                  | Observed evidence                                                                                             | Effect / owner                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Command CORS — returned after rollback | The earlier correction was rolled back as requested; the current response omits `Idempotency-Key` again.      | BE must allow the required header before repeating browser Draft commands. Gateway and successful multi-user acceptance remain separate. FE retains the required header.       |
| Profile provider absent                | Authenticated `GET` and `PATCH /api/v1/users/me` return `500 INTERNAL_ERROR`; no controller exists.           | Profile refresh/update cannot pass real integration. BE-CORE.                                                                                                                  |
| Admin account-list provider resolved   | New `2d52a38` reads return 200 for Admin and 403 for Researcher; existing FE table/filter/reload checks pass. | The old missing-provider issue is resolved. Account-changing Admin acceptance and shared missing-route handling remain separate.                                               |
| Domain test data missing               | `GET /api/v1/research-domains` returns an empty array.                                                        | No valid Domain can be selected for activation. Publish approved catalog data through the owning backend process; FE does not fabricate or insert it. BE-CORE / catalog owner. |
| Registration contract drift            | Runtime schema requires password minimum 12 and allows display name maximum 200; Harness declares 8 and 100.  | FE retains the approved constraints. BE-CORE / Harness owner must reconcile.                                                                                                   |
| Gateway runtime absent                 | The checked-out `gateway-service` has only its README; the running port is Core.                              | Successful local Core checks do not close the Gateway portion of C1. BE-PAPER.                                                                                                 |
| Scientific providers absent            | No Paper, graph, job, curation or finding controllers are published in this backend.                          | Existing FE clients/UI await actual providers. BE-PAPER / BE-AI.                                                                                                               |

No frontend proxy, mock fallback, removed idempotency header, guessed Domain, or fake success was introduced to make these checks pass.

## Browser evidence

The real Chromium Auth smoke test passes: password login, private Project list, cookie restoration after full reload, current-session logout and refresh rejection after logout. Requests use the configured backend origin, MSW/service workers are disabled, and no access token is persisted to browser storage.

On 12 November, the opt-in Project workflow confirmed safe network-error feedback and retained Draft input when CORS blocked creation, then failed its acceptance gate. Earlier on 15 November, the corrected local Core passed actual browser creation/edit/member/recycle/restore. That correction was later rolled back; current Project preflight again omits the required header. Node HTTP mutations alone do not establish browser CORS acceptance.

Google success requires an authorized provider session and client/origin configuration. OTP success requires inbox interaction. Multi-user collaboration needs a second verified test account. Successful Admin mutations need a dedicated Admin and disposable target accounts. These are outstanding acceptance cases, even when their rejection paths pass.

The user confirmed that a second verified Researcher account is not available for this run. No collaborator or recipient account was created or impersonated to fill that gap.

## 12 November frontend verification

- `npm ci`: passed; 405 packages installed, zero reported vulnerabilities.
- `npm run format:check`, `npm run lint`, `npm run typecheck`: passed.
- `npm run test:unit -- --coverage`: **142/142 tests passed across 8 files**, no pending tests. Lines 89.68%, branches 86.21%, functions 85.78%, statements 89.38%. Added/modified executable locations intersecting LCOV: 4/4 lines and 5/5 branches covered. Coverage thresholds and exclusions were unchanged.
- `npm run test:e2e -- --workers=2`: **12/12 mocked Chromium journeys passed**, no retries.
- Opt-in `npm run test:e2e:live`: **1 passed, 1 failed**. Auth succeeds; the Project acceptance test reports the missing command header allowance after verifying safe failure feedback and retained input.
- `npm run verify:api:live`: **35/35 published operations reached**, six failed provider/readiness/contract/CORS checks; exits 1 with `PARTIAL` status. Profile GET/PATCH and Admin-list failures account for three of those checks.
- `npm run build` and `npm audit --audit-level=moderate`: passed, zero reported vulnerabilities. The existing shared UI chunk size warning remains (about 877 kB minified / 290 kB gzip).
- Diff whitespace checks pass. A targeted scan found no local credentials in changed files or the production bundle; mock fixtures and the diagnostic probe are absent from that bundle. This is not a substitute for release SAST/DAST or image approval.

Raw unit/HTTP/quality evidence is ignored under `artifacts/live-api-verification/` and `coverage/`. The 12 November browser failure was temporarily resolved by the narrow backend change on 15 November, before the requested rollback. The required command-header assertion remains enforced, without automatic retries. No commit or Harness status change was made by the CORS correction or rollback.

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
