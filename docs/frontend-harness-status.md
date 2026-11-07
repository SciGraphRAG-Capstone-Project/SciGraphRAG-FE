# FE-WEB Harness implementation status

Baseline: Harness `bb03259`, feature/workflow 5.5 and HTTP contract `2.5.0-draft`, reviewed 7 November 2026. Scope is only `SciGraphRAG-FE`: shell, API client, mocks, UI and frontend verification. No Harness or backend repositories were edited.

## Implemented

The former local-preview providers have been replaced with typed Gateway clients and TanStack Query remote state. Ant Design Form owns form values. Public routes and navigation now follow the Project boundary and server-provided effective permissions. Access tokens stay in memory; refresh uses the HttpOnly cookie, concurrent refresh is shared, and requests retry at most once. Obsolete refresh responses cannot restore a signed-out session or overwrite a newer login. Private responses from a previous session are discarded, and old requests cannot retry with a new account's credentials. Account switches/sign-out cancel obsolete account reads and remove private caches without detaching the active account query. Login redirects only after authenticated account state is ready. A denied Project removes its descendant cache.

Projects start private and Draft with an optional catalog Domain; Active/Archived Domain changes are unavailable. Confirmed archive/unarchive/recycle/permanent-delete actions use the declared API. Collaboration supports Owner invitations, role changes, permission overrides, revoke/accept/decline, non-owner leave and member removal. Only the 15 customizable permissions have override inputs; all six protected permissions remain outside the editor. Reasons are required for overrides. Member/invitation lists are paginated.

The direct Project Paper Library exposes PDF, DOI, arXiv ID, Paper URL and search candidates. Search does not ingest automatically. Reference/candidate bulk commands use the batch contract, show item outcomes and request cancellation explicitly. PDF upload requires configured attestation text/version; the default requested access is Preview Only. Preview/download combine permission and source policy, unknown access fails closed, and binary responses must be PDF. Provenance, source rights and processing history are visible. Reprocess and unlink stay distinct from graph builds.

Only Owners can initiate selected-paper Full Builds. Build/job polling is finite, with manual refresh available. There is no manual graph-activation command. Graph inspection displays accepted and Needs Review assertions independently with qualifiers and evidence. Q&A shows citations, uncertainty and insufficient-evidence results. Discovery takes source/target/hops and uses server ranking/continuation, without inventing traversal filters or treating scores as probabilities. Curation exposes exactly five existing-target actions; assertion target selection follows the action's required status independently of the queue filter. Finding views preserve their historical snapshot and distinguish all three current-validity indicators.

Admin screens cover declared account status/soft-delete operations, a read-only Domain tree and visible processing jobs. Admin authority does not imply private Project membership. Responsive navigation and graph keyboard alternatives are retained; graph labels and links adapt to dark mode. The mock adapter is explicit, development/test-only, fictional and memory-based. Production does not silently fall back to fixtures.

All commercial screens/state (including AI Credits), Topic Profile and Corpus screens are removed. Community analysis and graph exports stay closed. Legacy standalone science routes lead to Project selection.

## Contracts and decisions still needed

These are intentionally closed or explained in the UI; the FE does not choose missing business rules.

| Gap                                                                                        | Current FE behavior                                                                                         | Handoff                                              |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `MSR-PRJ-LIFE-01`: activation readiness, restore target and in-flight behavior             | Activate/Restore disabled with an explanation                                                               | Product/Harness + BE-CORE                            |
| `MSR-MEM-RECOVERY-01`: complete transfer/recovery policy and recipient acceptance contract | Ownership transfer remains unavailable; no fabricated completion                                            | Product/Harness + BE-CORE                            |
| `MSR-MEM-INV-01`: duplicate pending-invitation policy                                      | Display server conflict; no resend command                                                                  | Product/Harness + BE-CORE                            |
| Guided Google account-linking challenge/response                                           | Configured ordinary Google credential exchange exists; no email-based auto-linking or invented linking step | BE-CORE + identity configuration                     |
| Advanced Library filters/sorting required by workflow but absent from list query           | Available pagination; advanced controls are not fabricated                                                  | BE-PAPER + Harness API owner                         |
| Bulk request excludes PDF items; multipart upload accepts one file                         | One PDF per upload; reference/candidate batches use the approved contract                                   | BE-PAPER + Harness API owner                         |
| Single ingestion returns a run ID without a public run-status/job linkage                  | Accepted outcome and Library refresh; no invented polling endpoint                                          | BE-PAPER                                             |
| Approved upload rights text/version and concrete byte limit                                | Production PDF upload waits for approved configuration; mock text is explicitly synthetic                   | Product + BE-PAPER                                   |
| Q&A ambiguity/clarification workflow lacks a challenge/selection DTO                       | Answered/insufficient-evidence outcomes implemented; no invented clarification payload                      | Harness API owner + BE-PAPER/BE-AI                   |
| Finding save requires `resultReferenceId`, absent from Q&A/path responses                  | Existing Findings can be read; Save remains disabled                                                        | BE-PAPER + Harness API owner                         |
| Discovery entity selection with `GRAPH_HIDDEN_PATH_DISCOVER` but no `GRAPH_VIEW` override  | Explain missing entity access rather than hang or bypass permissions                                        | Harness API owner: entity picker contract/permission |
| F17 Communities and F26 Export remain undecided                                            | Routes explain unavailability; no export permission added                                                   | Product/Harness                                      |
| Domain/Ontology writes and operational recovery APIs unresolved                            | Catalog/jobs read; no guessed publication, retry or reconciliation actions                                  | BE-CORE/BE-PAPER + Harness                           |
| No invitation inbox, per-device sessions, password-reset or account-role-editing contract  | No fabricated endpoints/screens for these actions                                                           | Relevant backend owner                               |

`STRUCT-P05` is handled with manual FE wire types and neutral fixtures, without backend runtime imports. The Harness active-feature count and a stale permission-catalog “blocked” note have editorial drift; the feature/workflow owners and canonical 21-permission table govern this implementation. Scientific production decisions (`PIPE-PROD-02`, traversal budget, deferred KG20 direction) are not frontend choices.

## Verification and limits

The integration suite covers HTTP boundary rules, session refresh/retry, permission isolation, Project lifecycle, membership, content rights, ingestion/cancellation, build activation presentation, evidence, curation and historical snapshots. Full-provider tests exercise router/shell wiring, cache isolation, uploads and account switching. Chromium covers real browser multipart upload, PDF blob preview, primary research journeys, direct-route role restrictions, and mobile/theme/sign-out behavior.

The screenshot inventory has 29 current screen/modal states, with desktop/mobile and three dark variants. Output is in ignored `artifacts/report-screenshots/harness-2026-11-07/`, including a gallery and audit manifest. Retired `SC-*` captures remain historical and should not be used for the current report.

Verified: TypeScript, ESLint, Prettier and production build pass. Chromium: **7/7** workflows pass. Screenshots: **61** images, **0** failed captures, **0** page exceptions and **0** horizontal page overflows. The production build has 24 JavaScript chunks; a scan found no mock handlers, synthetic paper content or demo credentials in those chunks. Vite still reports the shared UI chunk above its 500 kB warning threshold.

The final combined unit/component run passes **110/110 tests across 7 files**. Coverage: **91.12% lines**, **87.53% branches**, **90.97% statements** and **87.17% functions**. Existing thresholds remain unchanged. Long application journeys use a bounded 60-second DOM-test allowance; the browser scenarios retain their independent timing limits and run without retries. DOM cases clean generated CSS between roots to prevent cross-test theme leakage and stylesheet accumulation.

No real Gateway/Core/AI environment or provider credentials were used: backend authorization enforcement, refresh-cookie/CORS deployment, actual worker cancellation safety, real scholarly sources, scientific validity and Google account linking still require integration acceptance with backend owners.

Google button integration follows the [official Google Identity Services JavaScript reference](https://developers.google.com/identity/gsi/web/reference/js-reference). Provider tokens are sent to the declared Gateway endpoint for verification; the browser does not turn token claims into authorization.
