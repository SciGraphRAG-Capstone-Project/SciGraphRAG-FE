# Frontend alignment plan for the 7 November 2026 Harness

Status: historical pre-implementation plan. The authorized FE changes and current blockers are tracked in [implementation status](frontend-harness-status.md). Backend repositories and Harness files remain outside this task's edit scope.

Owner: `FE-WEB`. Reviewed against Harness commit `bb03259` and frontend commit `40e4128` on 7 November 2026. Feature/workflow baseline is 5.5; HTTP contract is `2.5.0-draft`. Recheck these revisions before implementation.

The frontend already has the approved stack and substantial reusable screen/layout work. It is still an offline prototype: feature screens use local fixtures/context, authentication does not create sessions, and MSW currently exercises the shared client rather than complete feature journeys. The next step is to complete `FE-001` against the new baseline, then deliver the existing Harness tasks in order using contract-shaped mocks. A fresh frontend scaffold is unnecessary.

## 1. Ownership and source of truth

The assignment in the screenshot matches [Harness TODO, section 2](../../Harness/TODO.md): FE owns the entire `SciGraphRAG-FE` repository, including shell, API client, mocks, UI and frontend tests. Backend changes remain with their owners.

| Boundary               | Responsibility and handoff                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| FE-WEB                 | Components, navigation, forms, feature DTOs/API functions, Query hooks, MSW fixtures, browser auth state, UI access affordances and FE verification. |
| BE-CORE                | Auth/session enforcement, Project lifecycle, membership/permissions, account and Domain/Ontology administration.                                     |
| BE-PAPER               | Public Gateway, ingestion/content/job APIs, graph/curation/finding orchestration and integration fixtures.                                           |
| BE-AI                  | Scientific execution, parser/worker, graph/retrieval behavior and AI-side fixtures.                                                                  |
| Harness/product owners | Missing decisions and authoritative API changes. FE records gaps and consumes approved revisions.                                                    |

Authoritative references:

- [01: features, roles and permissions](../../Harness/docs/01-feature-definition.md), particularly `MEM-PERM-01`, F10-F12, F13-F21 and RES-01..03.
- [02: workflow and lifecycle](../../Harness/docs/02-workflow.md), WF01, WF04-WF08, WF10-WF12 and WF14.
- [03: data and lineage](../../Harness/docs/03-database.md), including separate ingestion, processing and build states.
- [04: architecture](../../Harness/docs/04-techstack-architecture.md), browser-to-Gateway boundary and memory-only access tokens.
- [05: scientific pipeline](../../Harness/docs/05-ai-pipeline-spec.md), eligibility/evidence/ranking semantics; FE presents results and does not recreate the algorithms.
- [06: HTTP contract](../../Harness/docs/06-api-contract.yaml), authoritative paths, DTOs, enums, errors, cookie behavior and idempotency.
- [07: source structure](../../Harness/docs/07-codebase-structure.md), [08: engineering rules](../../Harness/docs/08-engineering-rules.md), and [09: verification](../../Harness/docs/09-testing.md).
- [TODO: FE task dependencies and C0-C3 integration checkpoints](../../Harness/TODO.md). A mocked journey does not prove real backend integration.

Do not mark a Harness task complete based on screen presence or compile success. Only one task should be in progress per person. This document does not change backlog status.

## 2. What changed and what the current FE needs

These are source-inspection findings, not results from a running backend.

| Area                          | Current FE evidence                                                                                                                                                                                              | Planned adjustment                                                                                                                                                                                                                                       | Trace                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Removed commercial scope      | `AppRouter.tsx` exposes five billing routes and four commercial Admin routes. `AppLayout.tsx`, `Profile.tsx`, billing providers and fixtures still expose plans/credits/subscriptions.                           | Remove commercial routes, navigation, components/providers, fixtures, usage copy and tests. Replace the existing mixed reconciliation screen only with approved operational functionality. AI Credits are also removed.                                  | F04-F09 removed; WF02/03/09 historical       |
| Project model                 | `entities/project/demo.ts` only represents Active/Archived; `Projects.tsx` creates Active projects and requires a Topic Profile with a hard-coded Domain list.                                                   | Use PRIVATE DRAFT creation, optional catalog Domain in DRAFT, locked Domain in ACTIVE/ARCHIVED, metadata editing by effective permission, archive/unarchive and Recycle Bin presentations. Remove Topic Profile/version/inclusion/coverage dependencies. | F10; PRJ-01..10; WF04                        |
| Paper organization            | `features/corpus`, `entities/corpus`, `PaperLibrary.tsx`, build forms and preview guards depend on Corpora.                                                                                                      | Replace with the Direct Project Paper Library. Remove collection creation/membership gates and corpus filters from scientific workflows. Keep historical lineage supplied by the server.                                                                 | F11-F13; WF04/05/12                          |
| Permissions and shell         | `entities/project/permissions.ts` has a fictional 12-code catalog, including Researcher build permission and export. `AppLayout.tsx` selects demo views partly from route paths.                                 | Consume the exact 21-code catalog and server-returned `currentMembership.effectivePermissions`. Keep system role distinct from current Project role. Remove the demo role selector from real mode. Hide protected override inputs.                       | F02/F24; MEM-PERM-01                         |
| Auth and server state         | `AuthScreens.tsx`/`Profile.tsx` are previews; providers hold local records. The shared Axios client deliberately strips Authorization. Query is installed, but feature screens have no API query/mutation hooks. | Add real-shaped auth/client/query layers behind MSW, then connect the same feature code to Gateway. Keep only UI selection/auth-memory state outside Query; remove mirrored server records from preview providers.                                       | F01-F03; WF01; FE-001/101                    |
| Ingestion                     | `PaperLibrary.tsx` offers PDF/arXiv/provider-ID/batch previews and requires a target Corpus; it has no rights attestation.                                                                                       | Provide Upload PDF, DOI, arXiv ID, Paper URL and candidate Search. Add provenance, technical-validation and rights states, plus per-item batch results and safe cancellation.                                                                            | F11/F12; PAP-IDENTITY-01/BATCH-01/CONTENT-01 |
| Builds                        | `Builds.tsx` uses Topic Profile/Corpus snapshots, relevance eligibility and a manual activation preview.                                                                                                         | OWNER-only initiation with exact selected Papers. Show candidate progress and automatic activation after mandatory gates; preserve the previous active graph on failure and during rebuild.                                                              | F13; WF05                                    |
| Q&A and exploration           | Existing workspace, evidence panels and Cytoscape views are reusable but fixture-driven.                                                                                                                         | Render Project/build-scoped typed responses, distinguish assertion status from eligibility, support insufficient evidence and contract-approved clarification, and retain citation/qualifier/source context.                                             | F14-F16; WF06                                |
| Hidden discovery              | `Discovery.tsx` adds a Relation filter and uses local traversal.                                                                                                                                                 | Limit inputs to Source, Target and Maximum Hops; use server-ranked Top-K results, opaque Show More cursor and structured per-hop evidence. The current demo hop range is not a production policy.                                                        | F18; WF07                                    |
| Curation                      | `ReviewDetail.tsx` exposes Reject, Edit details, Correct relation and Split entity.                                                                                                                              | Replace with exactly five permitted operations; content/evidence/qualifiers stay read-only. Refresh affected graph/retrieval/worklist data after applied effects.                                                                                        | F19-F21; WF08                                |
| Findings                      | Workspace Save toggles local state; `SavedResearch.tsx` opens prepared questions in the workspace.                                                                                                               | Add `features/findings`: explicit save, shared list and historical snapshot detail with separate current validity. Opening a Finding must not rerun the question/path or overwrite the snapshot.                                                         | RES-01..03; WF14                             |
| Admin and unresolved features | Domain/Ontology UI is missing; Communities/Exports and commercial Admin screens are reachable.                                                                                                                   | Keep approved account/job read and account-status controls; add catalog/ontology read presentations as contracts permit. Disable unavailable Domain writes/recovery/reconciliation. F17/F26 stay closed.                                                 | F22/F23; MSR-ADMIN-01; F17/F26               |
| Verification and reports      | Existing tests and coverage/screenshot inventories describe the older preview. MSW is used in `tests/integration/client.test.ts`, including a legacy plans URL.                                                  | Adapt assertions to approved behavior, add feature-level MSW journeys, then real-Gateway E2E. Update README, coverage map and screenshot manifests before recapturing. Preserve useful layout/accessibility checks.                                      | FE tasks; REL-404; docs/09                   |

## 3. Intended frontend structure and navigation

Keep the approved React/TypeScript/Vite/Ant Design/Cytoscape/Axios/Query stack and npm lockfile. Refactor feature by feature through the public `index.ts` surfaces.

- `app/config`: validated public environment settings and explicit mock/real mode. Start MSW only in development/test; missing backend responses must never fall back silently to fictional success.
- `shared/api/client` and `interceptors`: trusted Gateway transport, in-memory access-token attachment, correlation/error handling and single-flight refresh. Feature endpoint definitions stay in their feature.
- `features/<owner>/{api,hooks,model,types,components}`: manual wire DTOs, explicit DTO-to-view mapping, typed Query keys and Ant Form workflows. Create folders only when used. `STRUCT-P05` requires manual runtime DTOs and neutral fixtures; do not introduce a generated client workflow without the required approval.
- `features/findings`: saved-result workflow separated from graph rendering, as specified in docs/07.
- `entities`: reusable client representations; remove billing/corpus/Topic Profile models and preview stores as their consumers migrate.
- `tests/integration` and `tests/e2e`: contract-shaped fixtures/handlers and feature journeys. Reuse the same fixture source for browser and Node MSW adapters where practical. No imports from backend source classes.

Recommended browser route design is Project-scoped, for example `/projects/:projectId/papers`, `/projects/:projectId/builds`, `/projects/:projectId/graph`, `/projects/:projectId/discovery`, `/projects/:projectId/curation` and `/projects/:projectId/findings/:findingId`. These are UI routing choices, not new HTTP endpoints. Existing top-level scientific links can redirect through an explicitly selected accessible Project; when none exists, show Project selection/creation rather than silently choosing a sample Project.

Query keys include Project ID, build ID when relevant, pagination and actual request filters. Changing Project must clear selections/cursors and prevent previous-Project requests from populating the new view. Logout/account revocation clears sensitive Query data; membership loss removes that Project's cached content and stops its polling. The server remains the authorization authority.

Preserve the current visual language, responsive layout, keyboard focus/error boundaries and graph controls where they fit the new workflows. Avoid a simultaneous visual redesign.

## 4. Delivery sequence mapped to the team's backlog

### First: finish FE-001 and retire obsolete scope

`FE-001` is partially present, not complete. React, TypeScript, Vite, Ant, Router, Query, Axios, MSW, Vitest/RTL and Playwright already exist; do not reinstall/rebuild the scaffold for its own sake.

Deliverables:

1. Capture the existing baseline with the current quality commands; distinguish old expectations from implementation failures.
2. Remove reachable commercial/Topic Profile/Corpus behavior and close F17/F26 routes. Old removed URLs must not open working legacy screens.
3. Replace fictional permission constants with the canonical catalog. Build UI access helpers around server effective permissions plus lifecycle/resource states; these helpers are for presentation.
4. Add feature API functions and manual DTOs, neutral contract fixtures and reproducible drift checks against `docs/06` for the implemented operations. Avoid creating every unused DTO in one pass.
5. Establish browser/Node MSW startup, deterministic IDs and fixtures, reset behavior, and unhandled-request failures in tests. Model success, 401/403, 404, 409, 422, rate limit, timeout and server failure where applicable.
6. Extend the shared transport for trusted in-memory auth and single-flight refresh. Preserve safe field-error decoding, origin/path restrictions and correlation IDs. Use idempotency keys only where the contract declares them, retaining a key for a retry of the same logical action.

Acceptance: existing stack still builds; client/MSW smoke works; no removed workflow remains reachable; no token persistence; unknown responses fail safely. Run the project's quality commands and retain their evidence. Integration checkpoint: `C0` with backend owners for envelopes, correlation and fixtures.

Primary files: `src/app/{layouts,providers,router}`, `src/shared/api`, `src/entities/project/permissions.ts`, legacy billing/corpus consumers, `.env.example`, tests and CI where needed. Preserve the user's existing `.gitignore` change.

### Next: FE-101, then FE-102

**FE-101: authentication and private Project foundation.** Dependency: FE-001.

- Wire login/register/OTP/profile through feature APIs and MSW. Derive OTP expiration/resend timing from responses; do not invent a password-reset, session-list or account-linking endpoint.
- Keep system roles `RESEARCHER`/`ADMIN` separate from Project roles `OWNER`/`RESEARCHER`/`CURATOR`. Pending verification, suspended, deleted/unavailable account and signed-out states need explicit handling.
- Keep access tokens only in memory; refresh uses the HttpOnly cookie through Gateway. Concurrent 401 responses trigger one refresh, waiting requests retry at most once, and refresh itself never recursively refreshes.
- Distinguish logout current from logout all. Show completion only after server revocation succeeds; local state cleanup alone does not prove revocation.
- Replace Project forms/list/detail with contract models: PRIVATE DRAFT creation; optional Domain from `GET /api/v1/research-domains`; metadata edits; locked active Domain; archive/unarchive; Recycle Bin, restore and early permanent-delete presentations using server timestamps.
- Do not implement a frontend activation-readiness rule, infer a restore destination or auto-transfer ownership. Keep affected lifecycle actions closed where the missing decision is required.

Acceptance: mocked login/OTP/refresh/logout and Project journey; no Project metadata leak for non-members; domain/lifecycle guards; Project switch and empty-account cases. At `C1`, connect this slice to a confirmed public Gateway/Core implementation without changing UI models.

**FE-102: Direct Library and five ingestion methods.** Dependency: FE-001; follow FE-101 for a usable Project context.

- Replace Corpus selection with current Project scope. Provide the five input methods from F11. Search returns selectable candidates and never auto-ingests them.
- Add upload rights attestation, default requested access `PREVIEW_ONLY`, and an explicit request for allowed redistribution/download. Match the multipart contract; do not upload directly to S3.
- Render source/method, retrieval/version timing, validation summary, rights basis/access level and safe provenance. Do not expose private object references.
- Handle duplicate existing-Paper outcomes, unavailable full text, scanned-only/unreadable rejection, domain soft warning, partial processing and manual recovery. No OCR promise, relevance approval gate or Input Coverage percentage.
- Treat authors/year/venue/abstract as optional when minimum identity/full-text gates pass. FE does not manufacture missing metadata or the server's final SHA-256.
- Track ingestion/processing separately and never start a graph build on ingestion success.

Acceptance: all five method states, source errors, missing optional metadata, attestation, access-denied and technical-validation presentations. Library advanced query and bulk-PDF details depend on contract clarifications below.

### Then: FE-201, followed by FE-202

**FE-201: membership and exact permissions.** Dependency: FE-101.

- OWNER-only email invitation with RESEARCHER/CURATOR assignment. New users register and verify the invited email before accepting. Support Accept/Decline/Revoke and server-derived seven-day expiry; expired/declined/revoked invitations require a new invitation, not Resend.
- Render the canonical 21 permissions and use the server's role defaults/protected/customizable metadata. Provide Inherit/Allow/Deny inputs only for customizable permissions. Invitation creation does not submit overrides because its request only accepts email and role.
- Protected rows have no override controls: `PROJECT_VIEW`, `PROJECT_LIFECYCLE_MANAGE`, `MEMBER_MANAGE`, `OWNERSHIP_TRANSFER`, `PAPER_UNLINK`, `GRAPH_BUILD_INITIATE`. Remove legacy codes such as `GRAPH_BUILD_START`, `CORPUS_MANAGE` and `GRAPH_EXPORT`.
- Add member removal, confirmed non-owner leave and accepted voluntary-transfer presentations. Keep unresolved old-owner/recovery outcomes closed; do not invent owner demotion, transfer expiry or cancel states.
- Apply membership lifecycle restrictions: DRAFT/ACTIVE permitted operations; ARCHIVED only OWNER remove/non-owner leave; RECYCLE_BIN blocks ordinary membership operations. Rejoin uses a new invitation/defaults and does not restore old overrides.
- Re-fetch effective access and evict cached Project data on known membership loss or denied responses. Backend enforcement is still required for immediate revocation across sessions.

Acceptance: role/default/override matrix tests, protected controls absent, Admin without Project membership denied, lifecycle cases, invited-email mismatch, and server-confirmed removal/leave UX. Duplicate-pending invitation races remain a narrow blocker.

**FE-202: bulk ingestion and controlled content access.** Dependency: FE-102.

- Submit 1..100 reference items using the current bulk contract. Display independent results, duplicate references and mixed success/failure without rolling back successful Papers. Reflect the one-active-batch-per-Project conflict.
- Show actual server-reported progress; max-four worker concurrency is a backend bound, not a browser scheduler or user quota.
- Cancel requests show `CANCEL_REQUESTED` until a returned terminal state confirms completion. Preserve successful items and handle `PARTIALLY_CANCELLED`; never turn a button click into fabricated cancellation success.
- Bound polling, stop on terminal state, pause appropriately and stop when access is lost. Keep general job states separate from batch states.
- Preview requires view permission plus `PREVIEW_ONLY` or `DOWNLOAD_ALLOWED`; download requires download permission plus `DOWNLOAD_ALLOWED`. Unknown/restricted rights fail closed. Handle fresh denial even when a previously loaded button was enabled.
- Add OWNER unlink confirmation and fresh re-add ingestion. Unlink does not delete historical evidence or rebuild the graph.
- Implement server-side Library search/filter/sort only after its query contract is supplied; filtering one loaded page must not be presented as searching the whole Library.

Acceptance: 0/1/100/101 bounds, active-batch conflict, partial outcomes, cancel races/polling stop, and all three access levels crossed with view/download permission. `C2` connects membership, ingestion and content flows to Gateway.

### Then: FE-301 and FE-302

**FE-301: build, jobs and evidence visualization.** Dependencies: FE-202 and approved OpenAPI fixtures.

- Only OWNER sees Full Build initiation. Select exact eligible Project Papers and show the build's recorded configuration/ontology lineage; remove Corpus/Topic Profile/relevance-decision inputs.
- Use wire `GraphBuildStatus` values: QUEUED/RUNNING/VALIDATING/ACTIVE/FAILED. Display labels can explain readiness checks without inventing another wire enum.
- Remove manual Activate; describe automatic activation after gates. Preserve the current active graph while a candidate runs/fails. Explain that fresh builds do not carry manual curation into the new graph.
- Render bounded Cytoscape data from typed responses. Show ACCEPTED and NEEDS_REVIEW differently; the latter is inspectable but is not trusted retrieval evidence.
- Reuse evidence panels for canonical entities/aliases/types/mentions, independent assertions, qualifiers, exact source location and provenance. One-hop exploration does not become a new research mode.

Acceptance: OWNER/non-OWNER controls, no active graph, running/failed/successful candidate, stale build conflict, evidence access and empty/bounded graph states.

**FE-302: research workflows, in the following substeps.** Dependency: FE-301. These are subdivisions of the existing task, not new Harness IDs.

1. **Q&A:** server answers/citations/conditions/qualifiers/uncertainty, insufficient evidence and the approved ambiguity flow once represented in HTTP. Do not recreate retrieval or issue graph writes.
2. **Discovery:** Source/Target/Maximum Hops only; server scores/ranks; same-scope cursor continuation; per-hop evidence/explanation; explicit candidate/no-path caveats. Do not hard-code the production maximum, rerank locally or interpret scores as probabilities.
3. **Curation:** searchable/paginated NEEDS_REVIEW worklist and exactly Merge Existing Entities, Delete Existing Entity, Delete Existing Relation, Accept Existing NEEDS_REVIEW Assertion, Withdraw ACCEPTED Assertion. No Reject, split, create or content/evidence/qualifier editing. Show applied versus failed action states and refresh affected data; do not implement a complex impact-preview requirement.
4. **Findings:** save selected Q&A/path result via its server reference; list/open immutable Project-shared snapshots; show STILL_SUPPORTED, NO_LONGER_SUPPORTED or UNABLE_TO_VERIFY separately. No private toggle, auto-rerun, overwrite, or invented edit/delete endpoint.
5. **Approved Admin UI coverage:** align account list/status/soft-delete with existing public operations and auditable reasons. Keep Domain/Ontology/job read views contract-bound; leave unsupported write/recovery/reconciliation controls closed. Coordinate with `CORE-301`; this coverage is FE-owned even though TODO has no separate Admin FE task.

Acceptance: complete mocked research journey plus stale scope/status/permission/error cases. Finding save and ambiguity handling cannot be declared integrated until the missing contract links are resolved. `C3` verifies selected Papers -> candidate build -> active graph/Q&A -> curation -> Finding with real services.

### Finally: REL-404 and team release evidence

- Run Playwright against the real Gateway, with mocks explicitly disabled and separate configuration/reporting from mocked browser tests. Cover auth -> membership -> ingestion -> OWNER build -> graph/Q&A -> hidden discovery -> curation -> Finding. A complete mock run is not `RELEASE-GATE-01`.
- Verify keyboard/focus behavior, responsive layout, safe error/empty/partial/access-denied displays, expired sessions, revoked membership, file upload, preview/download and bounded polling.
- Adapt existing tests asserting removed billing/corpus/Topic Profile/manual-activation/Reject behavior. Keep useful regressions and add negative assertions that removed features cannot be reached.
- Update `README.md`, `docs/ui-coverage.md`, `docs/backend-alignment.md`, report screen/flow manifests and screenshot instructions. Recapture screenshots after approved UI behavior settles, retaining the role/Project state represented in each capture. No diagram/report-DOCX edit is included here.
- Keep existing coverage thresholds. Add changed-code evidence for Harness requirements: at least 80% changed executable lines, 70% changed branches, at least 70% overall lines and all applicable critical scenarios; existing stricter frontend thresholds must not be lowered.
- Retain CI checks, dependency audit and a trace matrix from feature/workflow -> public operation -> UI -> test evidence. Backend security/scientific correctness remains verified by the owning runtime and shared release journey.

## 5. Decisions and contract gaps to hand back

The plan can proceed on resolved work. The following rows block only their dependent behavior; they do not justify waiting to start FE-001. No Harness/API/backend changes are made by this plan.

| ID / issue                                        | Evidence and impact                                                                                                                                                                                                                                                                                    | FE action and required handoff                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MSR-PRJ-LIFE-01`                                 | TODO section 6; API activate/restore descriptions. Activation readiness, restore destination edge cases and in-flight transitions remain open.                                                                                                                                                         | Build the lifecycle shell and error states. Do not invent readiness or assume Restore -> ACTIVE. Product/BE-CORE supplies the addendum and response semantics before these affected actions are enabled.                                                                                                        |
| `MSR-MEM-RECOVERY-01`                             | WF11 and `createOwnershipTransfer`: recipient acceptance is confirmed, old-owner role and recovery/cancel/expiry details are not.                                                                                                                                                                      | Present known transfer states; keep unresolved completion/recovery paths closed. Product/BE-CORE must resolve the missing outcomes before claiming an end-to-end transfer.                                                                                                                                      |
| `MSR-MEM-INV-01`                                  | Duplicate pending Project+email and concurrency outcome policy is still missing.                                                                                                                                                                                                                       | Do not copy the current preview's duplicate-email decision into production. Handle generic documented conflict safely; await the exact invite/race outcome.                                                                                                                                                     |
| `MSR-F17-01`, `MSR-F26-01`                        | Community/Trend and Export are active but blocked. Export has no approved permission in the catalog.                                                                                                                                                                                                   | Remove access to working previews from the active app. No invented export formats, permission, downloadable output or community results.                                                                                                                                                                        |
| `MSR-ADMIN-01`                                    | API unresolved-contracts explicitly blocks Domain Catalog/Ontology writes; detailed recovery/reconciliation remains open.                                                                                                                                                                              | Read-safe UI and confirmed account operations can proceed. No fabricated Admin write/recovery APIs.                                                                                                                                                                                                             |
| `PIPE-PROD-02`, `PIPE-PROD-04`, `MSR-KG20-01`     | Model/runtime pins, traversal budget and deferred relation-direction policy remain unresolved.                                                                                                                                                                                                         | Consume status/ranking/evidence; do not expose guessed model choices, freeze a max-hop ceiling or make direction/proof claims. Real scientific release depends on BE-AI/approved decisions.                                                                                                                     |
| Library query contract                            | `listProjectPapers` declares only page/size, while PAP-12 requires combined Library search/filter/sort.                                                                                                                                                                                                | BE-PAPER/product must define supported parameters/sort values and semantics in docs/06. FE can implement pagination and reusable filter presentation without sending invented query fields.                                                                                                                     |
| Bulk PDF and ingestion tracking contract          | `BulkPaperIngestionRequest.items` references `PaperImportRequest`, whose methods exclude upload; multipart upload accepts one file. A single-ingestion accepted response exposes `ingestionRunId` but no direct run-detail GET/job linkage.                                                            | Implement reference batches and single upload as specified. Clarify batch-PDF transport and single-upload status linkage with BE-PAPER; do not emulate Project-wide batch rules with parallel unrelated uploads or invent a polling URL.                                                                        |
| Upload limits and attestation text                | `PaperUploadForm` requires a versioned rights attestation; a concrete upload size limit and the approved attestation statement/version are not supplied here.                                                                                                                                          | Obtain Gateway limits and approved statement/version for UX validation. Never invent a legal declaration/version or promise arbitrary upload sizes.                                                                                                                                                             |
| Save-result reference chain                       | `SaveResearchFindingRequest` requires UUID `resultReferenceId`; `QaResult`, `HiddenPath` and `HiddenPathResult` do not expose that reference.                                                                                                                                                          | BE-PAPER/BE-AI must agree how the selected result/path receives a saveable server reference and update docs/06. Do not generate a client UUID and pretend it identifies a server result.                                                                                                                        |
| Ambiguity and guided linking                      | F01/F16 and tests require guided linking and important entity clarification. Public API paths have no linking operation; `QaResult.outcome` only lists ANSWERED/INSUFFICIENT_EVIDENCE, and `PublicQaRequest` has no clarification selection.                                                           | Design safe entry/error presentations; request actual challenge/result/submission contracts from the owners. Do not auto-link matching emails or hide ambiguity as a successful answer.                                                                                                                         |
| Additional controls with no public contract       | Current invitation inbox/review creation/profile previews imply broader operations; docs/06 has Project invitation listing/accept/decline, assertion worklist/curation and logout current/all, but no user-wide invitation inbox, separate review-task creation or per-device session-list/revoke API. | Keep only supported actions connected. Use invitation-token entry routes as specified; do not invent inbox, review-create, account-role-edit, password-reset or session-management APIs. Request the missing operation if the team requires that interaction.                                                   |
| Harness wording drift (`SPEC_CONFLICT` to report) | `AGENTS.md:19` still says 20 active features/F10-F26; `01:569` says 19 and skips F25. `01:267` and WF11 exception wording still describe the permission catalog as blocked even though the canonical table, docs/06 enum and TODO resolve `MEM-PERM-01`.                                               | Report these exact locations for owner cleanup. The concern owners explicitly define 19 active feature IDs and the 21-code permission matrix; do not resurrect F25 or treat the resolved permission catalog as missing. Reconfirm before any disputed implementation; this plan does not silently edit Harness. |

API response enums are consumed from docs/06. For example build wire state is VALIDATING while the workflow summary says QUALITY_CHECK; persistence also has ingestion FINALIZED where the API says READY. Use explicit view mappings rather than copying persistence or prose labels into DTO unions.

## 6. First implementation batch and verification

Start with **FE-001**: remove obsolete scope, correct the permission/Project foundations, and prove one typed feature request through Axios -> MSW -> Query with safe auth/error handling. Then finish **FE-101** before expanding ingestion. This gives the team a coherent login/Project slice to integrate at C1 while backend work proceeds independently.

During implementation, use the repository's commands:

```powershell
npm.cmd ci
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit -- --coverage
npm.cmd run build
npm.cmd run test:e2e
```

Real-Gateway E2E additionally needs a separately configured running environment, approved fixtures, mock mode disabled and agreement on hostname/scheme/CORS/cookies. Do not point the browser at Core/private AI endpoints as a shortcut.

This planning review inspected local Harness and FE source, routes, packages, tests and CI. It did not run the application, execute the full quality suite, test backend endpoints or establish backend readiness. Only this plan document was added for the request.
