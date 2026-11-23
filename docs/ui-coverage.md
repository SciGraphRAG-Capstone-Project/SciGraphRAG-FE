# Current FE screen coverage

Current baseline: Harness `dc29933` (20 November 2026), public contract `2.5.1-draft`. Feature identifiers below follow `01-feature-definition.md`; UI coverage is distinct from live provider acceptance. Detailed behavior and unresolved contracts are tracked in [frontend-harness-status.md](frontend-harness-status.md).

Identity also includes `/forgot-password` (email request, OTP and new password) and password change within Profile. Administration includes the Deleted accounts tab and selectable Ontology release history. See [the current pull review](pull-alignment-2026-11-20.md) for API and verification details.

| Feature                  | UI and route                                                                       | Current boundary                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| F01 identity             | `/login`, `/register`, `/verify-email`, `/profile`                                 | Email/OTP forms, configured Google sign-in; explicit Google linking from Profile                                                     |
| F02 authorization        | Project navigation, direct-route guards, content controls                          | Server effective permissions; no role impersonation or Admin scientific bypass                                                       |
| F03 profile/session      | `/profile`                                                                         | Display name, current-session and all-session logout                                                                                 |
| F10 Projects             | `/projects`, `/projects/:projectId`                                                | Private Draft creation, metadata, active-domain activation, domain lock, recorded-state restoration and lifecycle                    |
| F11 discovery/ingestion  | `.../papers`                                                                       | Five source inputs, reference/candidate bulk, separate search/selection, cancellation                                                |
| F12 processing/status    | `.../papers/:paperId`, `.../jobs`                                                  | Provenance, source rights, content access, processing versions/reprocess                                                             |
| F13 graph construction   | `.../builds`, `.../builds/:buildId`                                                | OWNER exact selection, Full Build, automatic activation, finite polling                                                              |
| F14/F15 graph/evidence   | `.../graph`                                                                        | Search, one-hop exploration, accepted/review relations, independent assertions/qualifiers/source evidence                            |
| F16 scientific Q&A       | `.../workspace`                                                                    | Citations, qualifiers, uncertainty, insufficient evidence; clarification challenge blocked                                           |
| F18 hidden connections   | `.../discovery`                                                                    | Source/target/hops only, ranked evidence-backed paths, opaque server continuation                                                    |
| F19 review-task creation | No separate creation screen                                                        | Creation/flagging contract missing; no invented endpoint                                                                             |
| F20/F21 review/curation  | `.../curation`                                                                     | Existing-target merge/delete entity/delete relation/accept/withdraw only                                                             |
| F16/F18 saved Findings   | `.../findings`, `.../findings/:findingId`                                          | Historical snapshots and three current-support indicators; save-reference contract missing                                           |
| F22/F23 administration   | `/admin/users`, `/admin/domains`, `.../ontology`, `/admin/audit`, `/admin/monitor` | Account status/delete/restore, Domain metadata/status, immutable Ontology lifecycle and audit; job/recovery providers remain limited |
| F24 collaboration        | `.../members`, `/project-invitations/:invitationToken`                             | Roles, 15 customizable overrides with reasons, invites, revoke/accept/decline, leave/remove                                          |

F04–F09 and F17 are historical removed feature IDs. Topic Profile/Corpus paths are removed; F25 is a skipped ID. F17's old Community URLs return Page not found. F26 Export remains closed pending its decision. The current Harness catalog has 18 active feature IDs.

The screenshot inventory groups screens by user goal: Account → Projects and collaboration → Papers and processing → Research and evidence → Administration. These groups are report navigation, not additional actors or new business workflows.
