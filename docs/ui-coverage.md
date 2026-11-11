# Current FE screen coverage

Auth/Project baseline: Harness `0f1b0a4` (11 November 2026); other feature sections retain their prior implementation scope. Feature identifiers below follow `01-feature-definition.md`; detailed behavior and unresolved contracts are tracked in [frontend-harness-status.md](frontend-harness-status.md).

| Feature                  | UI and route                                              | Current boundary                                                                                                  |
| ------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| F01 identity             | `/login`, `/register`, `/verify-email`, `/profile`        | Email/OTP forms, configured Google sign-in; explicit Google linking from Profile                                  |
| F02 authorization        | Project navigation, direct-route guards, content controls | Server effective permissions; no role impersonation or Admin scientific bypass                                    |
| F03 profile/session      | `/profile`                                                | Display name, current-session and all-session logout                                                              |
| F10 Projects             | `/projects`, `/projects/:projectId`                       | Private Draft creation, metadata, active-domain activation, domain lock, recorded-state restoration and lifecycle |
| F11 discovery/ingestion  | `.../papers`                                              | Five source inputs, reference/candidate bulk, separate search/selection, cancellation                             |
| F12 processing/status    | `.../papers/:paperId`, `.../jobs`                         | Provenance, source rights, content access, processing versions/reprocess                                          |
| F13 graph construction   | `.../builds`, `.../builds/:buildId`                       | OWNER exact selection, Full Build, automatic activation, finite polling                                           |
| F14/F15 graph/evidence   | `.../graph`                                               | Search, one-hop exploration, accepted/review relations, independent assertions/qualifiers/source evidence         |
| F16 scientific Q&A       | `.../workspace`                                           | Citations, qualifiers, uncertainty, insufficient evidence; clarification challenge blocked                        |
| F18 hidden connections   | `.../discovery`                                           | Source/target/hops only, ranked evidence-backed paths, opaque server continuation                                 |
| F19 review-task creation | No separate creation screen                               | Creation/flagging contract missing; no invented endpoint                                                          |
| F20/F21 review/curation  | `.../curation`                                            | Existing-target merge/delete entity/delete relation/accept/withdraw only                                          |
| F16/F18 saved Findings   | `.../findings`, `.../findings/:findingId`                 | Historical snapshots and three current-support indicators; save-reference contract missing                        |
| F22/F23 administration   | `/admin/users`, `/admin/domains`, `/admin/monitor`        | Status changes, soft deletion, Domain read, visible jobs; writes/recovery blocked                                 |
| F24 collaboration        | `.../members`, `/project-invitations/:invitationToken`    | Roles, 15 customizable overrides with reasons, invites, revoke/accept/decline, leave/remove                       |

F04–F09 are removed. F25 Topic Profile/Corpus paths are removed. F17 Communities and F26 Exports are closed pending decisions. The Harness active-feature count has editorial drift; this table follows the feature/workflow/API concern owners.

The screenshot inventory groups screens by user goal: Account → Projects and collaboration → Papers and processing → Research and evidence → Administration. These groups are report navigation, not additional actors or new business workflows.
