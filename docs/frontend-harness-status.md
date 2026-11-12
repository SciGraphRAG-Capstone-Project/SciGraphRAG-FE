# FE-WEB Harness implementation status

Current Auth/Project review: Harness `0f1b0a4`, HTTP contract `2.5.0-draft`, 11 November 2026. FE-101 changes stay in `SciGraphRAG-FE`; the assigned Harness TODO status is tracked separately. Backend source is unchanged. Other feature sections below describe the existing implementation, not completion of later Harness tasks.

Live integration on 12 November calls all 35 published backend operations against local Core on port 8080. The Auth browser smoke test passes; Project browser creation is blocked by backend CORS. Profile providers, catalog readiness and further acceptance are still pending. See [live API status](live-api-status.md) for the success/denial distinction and the backend handoff. These checks do not close C1 or change a Harness task status.

## Implemented

The former local-preview providers have been replaced with typed Gateway clients and TanStack Query remote state. Ant Design Form owns form values. Public routes and navigation now follow the Project boundary and server-provided effective permissions. Access tokens stay in memory; refresh uses the HttpOnly cookie, concurrent refresh is shared, and requests retry at most once. Obsolete refresh responses cannot restore a signed-out session or overwrite a newer login. Private responses from a previous session are discarded, and old requests cannot retry with a new account's credentials. Account switches/sign-out cancel obsolete account reads and remove private caches without detaching the active account query. Login redirects only after authenticated account state is ready. A denied Project removes its descendant cache. Active users can explicitly link a verified Google identity from Profile. The protected link request returns the current User, preserves the session and Project caches, and uses the same bounded refresh and stale-response guards as other protected requests. Same-email accounts never auto-link. Late email/Google sign-in responses cannot replace a newer in-memory session or undo sign-out.

Projects start private and Draft with an optional catalog Domain; Active/Archived Domain changes are unavailable. Activation requires a valid name and one active catalog Domain, then locks the Domain. Papers and additional members are not prerequisites. Restore returns the server-recorded pre-delete state before the retention deadline and rechecks the Domain for Active restoration. Activation, archive/unarchive, restore, recycle and permanent-delete use the declared APIs; rejected operations show an error and support retry. Collaboration supports Owner invitations, role changes, permission overrides, revoke/accept/decline, non-owner leave and member removal. Only the 15 customizable permissions have override inputs; all six protected permissions remain outside the editor. Reasons are required for overrides. Member/invitation lists are paginated.

The direct Project Paper Library exposes PDF, DOI, arXiv ID, Paper URL and search candidates. Search does not ingest automatically. Reference/candidate bulk commands use the batch contract, show item outcomes and request cancellation explicitly. PDF upload requires configured attestation text/version; the default requested access is Preview Only. Preview/download combine permission and source policy, unknown access fails closed, and binary responses must be PDF. Provenance, source rights and processing history are visible. Reprocess and unlink stay distinct from graph builds.

Only Owners can initiate selected-paper Full Builds. Build/job polling is finite, with manual refresh available. There is no manual graph-activation command. Graph inspection displays accepted and Needs Review assertions independently with qualifiers and evidence. Q&A shows citations, uncertainty and insufficient-evidence results. Discovery takes source/target/hops and uses server ranking/continuation, without inventing traversal filters or treating scores as probabilities. Curation exposes exactly five existing-target actions; assertion target selection follows the action's required status independently of the queue filter. Finding views preserve their historical snapshot and distinguish all three current-validity indicators.

Admin screens cover declared account status/soft-delete operations, a read-only Domain tree and visible processing jobs. Admin authority does not imply private Project membership. Responsive navigation and graph keyboard alternatives are retained; graph labels and links adapt to dark mode. The mock adapter is explicit, development/test-only, fictional and memory-based. Production does not silently fall back to fixtures.

The 8 November UI review and redesign organizes navigation and the overview around scientific research tasks, adds mobile Project context/switching and compact paper rows, and brings source inspection beside the graph or into a mobile drawer. Shared statuses, dates, qualifier/snapshot rendering, semantic colors and persisted themes make evidence and outcomes easier to read. The API contracts and effective-permission rules remain unchanged. See [UI design](ui-design.md) for the presentation conventions.

All commercial screens/state (including AI Credits), Topic Profile and Corpus screens are removed. Community analysis and graph exports stay closed. Legacy standalone science routes lead to Project selection.

## Contracts and decisions still needed

These are intentionally closed or explained in the UI; the FE does not choose missing business rules.

| Gap                                                                                       | Current FE behavior                                                                       | Handoff                                              |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `MSR-MEM-RECOVERY-01`: post-transfer old-owner outcome and recovery details               | Ownership transfer remains unavailable; no fabricated completion                          | Product/Harness + BE-CORE                            |
| `MSR-MEM-INV-01`: duplicate pending-invitation policy                                     | Display server conflict; no resend command                                                | Product/Harness + BE-CORE                            |
| Advanced Library filters/sorting required by workflow but absent from list query          | Available pagination; advanced controls are not fabricated                                | BE-PAPER + Harness API owner                         |
| Bulk request excludes PDF items; multipart upload accepts one file                        | One PDF per upload; reference/candidate batches use the approved contract                 | BE-PAPER + Harness API owner                         |
| Single ingestion returns a run ID without a public run-status/job linkage                 | Accepted outcome and Library refresh; no invented polling endpoint                        | BE-PAPER                                             |
| Approved upload rights text/version and concrete byte limit                               | Production PDF upload waits for approved configuration; mock text is explicitly synthetic | Product + BE-PAPER                                   |
| Q&A ambiguity/clarification workflow lacks a challenge/selection DTO                      | Answered/insufficient-evidence outcomes implemented; no invented clarification payload    | Harness API owner + BE-PAPER/BE-AI                   |
| Finding save requires `resultReferenceId`, absent from Q&A/path responses                 | Existing Findings can be read; Save remains disabled                                      | BE-PAPER + Harness API owner                         |
| Discovery entity selection with `GRAPH_HIDDEN_PATH_DISCOVER` but no `GRAPH_VIEW` override | Explain missing entity access rather than hang or bypass permissions                      | Harness API owner: entity picker contract/permission |
| F17 Communities and F26 Export remain undecided                                           | Routes explain unavailability; no export permission added                                 | Product/Harness                                      |
| Domain/Ontology writes and operational recovery APIs unresolved                           | Catalog/jobs read; no guessed publication, retry or reconciliation actions                | BE-CORE/BE-PAPER + Harness                           |
| No invitation inbox, per-device sessions, password-reset or account-role-editing contract | No fabricated endpoints/screens for these actions                                         | Relevant backend owner                               |

`STRUCT-P05` is handled with manual FE wire types and neutral fixtures, without backend runtime imports. The Harness active-feature count and a stale permission-catalog “blocked” note have editorial drift; the feature/workflow owners and canonical 21-permission table govern this implementation. Scientific production decisions (`PIPE-PROD-02`, traversal budget, deferred KG20 direction) are not frontend choices.

## Verification and limits

On 11 November 2026, FE-101 Auth/Project verification against Harness `0f1b0a4` passes: **139/139 unit/component tests across 8 files** and **12/12 mocked Chromium workflows**, with no skips or retries. Activation, recorded-state restoration, Domain editing/locking, conflict retry, explicit Google linking and late credential-response rejection are covered. An existing combined Paper test exceeded its 90-second limit during verification; ingestion/cancellation and document access/unlinking now run as independent journeys with every assertion and the existing limits retained. The final complete run passes both.

V8 coverage is **89.66% lines, 86.27% branches, 89.37% statements and 85.76% functions**, improving all four metrics over the preceding FE-001 result. Added/modified executable source locations measured by intersecting the diff against `b997402` with LCOV are **89.47% lines (34/38)** and **100% branches (51/51)**; the existing central test-infrastructure exclusions are retained. Clean install, formatting, lint, types, production build and dependency audit pass, with zero audit findings. The production bundle contains 30 JavaScript chunks and no scanned mock handlers or synthetic credentials. The existing shared UI chunk warning remains at approximately 877 kB minified / 290 kB gzip.

The final commands are:

```powershell
npm.cmd ci
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit -- --coverage --reporter=verbose --reporter=json --outputFile.json=artifacts/fe-101-verification/unit.json
npm.cmd run build
$env:PLAYWRIGHT_JSON_OUTPUT_FILE = 'artifacts/fe-101-verification/chromium.json'
npm.cmd run test:e2e -- --workers=2 --reporter=list,json
npm.cmd audit --audit-level=moderate --json
```

Trace: `F01/F02/F03/F10`, `WF01/WF04`, `AUTH-07/AUTH-10`, `PRJ-04/05/06/09`, `linkGoogleIdentity`, `activateProject`, `restoreProject`, and frontend scenarios for `SYS-WF01/SYS-WF04`. Only existing approved HTTP contracts are consumed; no schema or migration changes are introduced. Raw reports are ignored under `artifacts/fe-101-verification/` and `coverage/`. Backend source is unchanged. This completes FE-101's MSW scope; checkpoint C1 still needs the real Gateway and the integration dependencies in [backend alignment](backend-alignment.md#integration-handoff).

The 10 November fixes cover cookie-only current logout, bounded refresh for logout-all, Project deletion navigation/cache cleanup, shared confirmation error handling, lazy graph rendering and inspector keyboard focus. The latest backend dependencies are in [backend alignment](backend-alignment.md#integration-handoff). Earlier dated results below remain historical.

Verified against Harness `c67cef6`: clean install, format, lint, typecheck, production build and dependency audit pass (zero findings). All **115 unit/component tests across 7 files** and **11 mocked Chromium workflows** pass, with no skips/retries. V8 coverage is **89.57% lines, 85.56% branches, 89.24% statements and 85.66% functions**; the existing thresholds pass. Scoped overrides for `follow-redirects` and the TypeScript ESLint parser's `minimatch` fix transitive audit findings; keep the parser override under review until upstream supports the patched major.

`FE-001` now includes the missing frontend Dockerfile, an allowlisted build context and non-root static serving. The final image passed Nginx configuration/health checks, seven HTTP/Chromium serving checks and build-input/bundle inspection. Local environment files, runtime artifacts, development fixtures and the MSW worker are excluded. The build rejects a missing public Gateway origin. The serving checks simulated an anonymous Gateway response; no real Gateway browser run is claimed.

These results were obtained with Node 24.13.0/npm 11.6.2 using the README commands, `npm run test:unit -- --coverage`, `npm run test:e2e -- --workers=2` and `npm audit --audit-level=moderate`. Local raw evidence is ignored under `artifacts/fe-001-verification/` and `coverage/`. The shared framework/UI bundle still triggers Vite's size warning at about 877 kB minified / 290 kB gzip; its warning threshold was not raised. Production image approval/scanning (`ARCH-P04`), TLS and real Gateway/CORS/cookie acceptance remain release work.

The integration suite covers HTTP boundary rules, session refresh/retry, permission isolation, Project lifecycle, membership, content rights, ingestion/cancellation, build activation presentation, evidence, curation and historical snapshots. Full-provider tests exercise router/shell wiring, cache isolation, uploads and account switching. Chromium covers real browser multipart upload, PDF blob preview, primary research journeys, direct-route role restrictions, and mobile/theme/sign-out behavior.

The screenshot inventory has 29 current screen/modal states, with desktop/mobile and three dark variants. The redesigned output is in ignored `artifacts/report-screenshots/harness-2026-11-08/`, including a gallery and audit manifest. Earlier dated galleries and retired `SC-*` captures remain historical and should not be used to describe the current UI.

Verified 8 November: TypeScript, ESLint, Prettier and production build pass. Chromium: **9/9** workflows pass, including collapsed navigation and theme/contrast regressions. Additional layout checks cover paper lists, selected graph inspection and selected scientific review at 320, 390, 768, 1024 and 1440 pixels: **15** checks, no page overflow or browser exceptions. Screenshots: **61** images, **0** failed captures, **0** page exceptions and **0** horizontal page overflows. The production build has 27 JavaScript chunks; a scan found no mock handlers, synthetic paper content or demo credentials in those chunks. Vite still reports the shared UI chunk above its 500 kB warning threshold.

The combined unit/component run passes **110/110 tests across 7 files**. The last coverage measurement is from the 7 November Harness-alignment baseline: **91.12% lines**, **87.53% branches**, **90.97% statements** and **87.17% functions**; coverage was not remeasured for the UI redesign. Existing thresholds remain unchanged. Long application journeys use a bounded 60-second DOM-test allowance; the browser scenarios retain their independent timing limits and run without retries. DOM cases clean generated CSS and saved theme preferences between roots to prevent cross-test leakage and stylesheet accumulation.

The mocked frontend suites use no real Gateway/Core/AI environment or provider credentials: backend authorization enforcement, refresh-cookie/CORS deployment, actual worker cancellation safety, real scholarly sources, scientific validity and Google account linking still require integration acceptance with backend owners.

Google button integration follows the [official Google Identity Services JavaScript reference](https://developers.google.com/identity/gsi/web/reference/js-reference). Provider tokens are sent to the declared Gateway endpoint for verification; the browser does not turn token claims into authorization.
