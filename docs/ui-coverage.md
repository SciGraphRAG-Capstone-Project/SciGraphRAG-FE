# Frontend design coverage

This inventory covers the approved product features in the sibling Harness. All screens are offline design previews. Local form validation, sample state changes, filters, dialogs, and sample JSON downloads are available; account authentication, API integration, real payments, scientific processing, and durable persistence are deferred.

| Feature                          | UI and routes                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01 Authentication               | `/login`, `/register`, `/verify-email`: local/Google sign-in presentation, password confirmation, OTP, invalid/expired/limited states, resend preview                                 |
| F02 Authorization                | Project role and permission presentation, read-only project states, `/access-denied`; demo role navigation is not authorization                                                       |
| F03 Profile/account status       | `/profile`, `/admin/users`: profile form, account/status inspection, sign-out confirmation                                                                                            |
| F04 Plans                        | `/billing/plans`: fictional offers, feature/limit comparison                                                                                                                          |
| F05 Payment                      | `/billing/checkout`, `/billing/payments`: review, pending, confirmed, cancelled, failed, transaction inspection                                                                       |
| F06 Subscription lifecycle       | `/billing/subscription`: active/expiring/expired/suspended/cancelled examples, change/cancel requests                                                                                 |
| F07 Entitlement/quota            | Plan comparisons, subscription resource usage, project/build eligibility presentation                                                                                                 |
| F08 Credit wallet/history        | `/billing/credits`: balance, reservation, settlement, release and grant examples, ledger filters/details                                                                              |
| F09 Usage reservation/settlement | Credit detail drawer, build request notice; preview only, no wallet effects                                                                                                           |
| F10 Project management           | `/projects`, `/projects/:projectId`: create/search/edit/archive, domain, versioned topic scope and criteria                                                                           |
| F11 Corpus/intake                | `/corpora`, `/papers`: corpus create/edit/delete, membership removal, PDF/arXiv/Semantic Scholar/OpenAlex/batch import previews                                                       |
| F12 Paper processing             | `/papers/:paperId`, `/jobs`: version/lineage, source preparation, reprocessing and retry requests                                                                                     |
| F13 Graph construction           | `/builds`, `/builds/:buildId`: frozen source snapshot, stages, readiness, failure and activation confirmation                                                                         |
| F14 Graph exploration            | `/graph`: interactive canvas, concept/relation/source inspection, search and filters                                                                                                  |
| F15 Evidence inspection          | Paper details, graph selection, workspace evidence panel and per-hop source passages                                                                                                  |
| F16 Grounded QA                  | `/workspace`: cited prepared answers, insufficient evidence, loading/error/empty examples                                                                                             |
| F17 Communities/trends           | `/communities`: grouped concepts, prepared summaries, evidence limits, representative sources and fictional publication distribution                                                  |
| F18 Hidden connections           | `/discovery`: source/target selection, example hop/relation bounds, path presentation, per-hop evidence, disconnected case                                                            |
| F19 Review creation              | `/reviews/new`: target/type, build, reason, evidence, priority and assignee                                                                                                           |
| F20 Review workspace             | `/curation`, `/curation/review/:id`: queue, source comparison, assignment and claim previews                                                                                          |
| F21 Curation decisions           | Merge, split, edit, approve, reject and request-evidence proposals with confirmation; no task is resolved or graph updated                                                            |
| F22 Commercial administration    | `/admin/users`, `/admin/plans`, `/admin/subscriptions`, `/admin/payments`, `/admin/credits`: record inspection and reasoned proposals                                                 |
| F23 Operations/reconciliation    | `/admin/monitor`, `/admin/reconciliation`: safe failures, recovery evidence, reason, preview activity; uncertain outcomes remain explicit                                             |
| F24 Membership/invitations       | `/projects/:projectId/members`, `/invitations`: invite/withdraw, role/permission overrides, remove, accept/decline, expired/wrong-account examples                                    |
| F25 Topic relevance              | `/papers/:paperId`: relevant/warning/insufficient/failed examples and reasoned inclusion/exclusion/validation requests                                                                |
| F26 Graph export                 | `/exports`: full/subgraph/community/neighborhood scopes, JSON/GraphML/CSV archive request presentation, ready/processing/failed records and a separately labeled sample JSON download |

Additional screens: `/saved` provides prepared saved research examples; `/admin/settings` provides workspace preference previews; unknown paths show a 404 fallback.

Scientific fixtures belong to the Connected literature sample project. Selecting or creating another project shows empty research states. New projects can create collections and preview source intake without borrowing another project’s papers or builds.

Project details, members, invitations, permission overrides, corpora and their paper membership, profile edits, and plan offers share in-memory state across navigation. Corpus choices in the library, intake form, and new build preview use the same project collection data. Profile edits update the shell and your membership display. Plan administration updates available preview offers and checkout, while existing subscription, payment, and credit snapshots remain frozen. Reloading the application resets all preview edits; authentication and durable persistence are deferred.

The library’s selected collection and reconciliation target follow the URL and browser history. Checkout resets its payment-state example when the selected offer changes. Reconciliation drafts are scoped to their case. Mobile navigation includes account destinations and returns focus to the opened page.

Build proposals include only prepared sample sources still in the chosen collection. After editing the topic profile, the UI requires fresh validation before proposing another build; the preview cannot perform that validation. Existing build snapshots and evidence remain unchanged when collection membership or current scope changes.

Plan prices, credit amounts, counts, dates, identities, research content, and publication bars are fictional examples. The discovery page traverses only the small existing sample graph. It does not select a production retrieval/ranking algorithm, a production hop limit, or an unresolved scientific pipeline method. All export request formats are presentations; only the separately labeled sample JSON artifact is generated locally.

Use `npm run dev -- --configLoader runner` when the Windows sandbox prevents Vite's default config bundler from reading ancestor directories. The same flag works with `npm run build`. Existing dependencies and the API client boundary are unchanged.
