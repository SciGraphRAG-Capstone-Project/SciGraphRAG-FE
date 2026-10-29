# Backend alignment review — 2026-10-29

Reviewed the local Harness and the newly pulled `SciGraphRAG-BE` at `fa0520f`. This records source inspection, not live full-stack verification or a claim that local branches match their remotes. Backend and Harness files were left unchanged. Feature screens remain offline previews.

## Frontend decisions

- Keep the approved stack: React, TypeScript, Vite, Ant Design, Cytoscape.js, Axios, TanStack Query, and Ant Design Form. The recent Harness changes do not require a stack replacement.
- Keep the existing offline screen previews. No feature screen currently calls the HTTP client or authenticates a user.
- Use `http://localhost:5173` for local development and fail if the port is occupied. This matches the backend's default `CORE_WEB_ORIGIN`.
- Keep all eventual browser API traffic behind the public Gateway at `/api/v1/**`. The example `VITE_API_BASE_URL=http://localhost:8080` is not evidence of a runnable Gateway: Core defaults to port `8080` in the local setup.
- Preserve bounded validation details in the shared client for future Ant Form feedback. The client retains only `field` and `reason` on `422 VALIDATION_ERROR`; features must match known fields and render reasons as text. Rejected values are discarded.

Sources: [stack](../../Harness/docs/04-techstack-architecture.md), [structure](../../Harness/docs/07-codebase-structure.md), [engineering rules](../../Harness/docs/08-engineering-rules.md), and [public API contract](../../Harness/docs/06-api-contract.yaml).

## Implemented backend surface

Core includes [AuthController](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/identity/controller/AuthController.java). All seven routes below use `POST`:

| Path suffix under `/api/v1/auth` | Response                                           |
| -------------------------------- | -------------------------------------------------- |
| `/register`                      | `201`, OTP challenge                               |
| `/email-verifications/confirm`   | `200`, verified user; sign-in is a separate step   |
| `/email-verifications/resend`    | `200`, OTP challenge                               |
| `/login`                         | `200`, access session and HttpOnly refresh cookie  |
| `/google`                        | `200`, access session and HttpOnly refresh cookie  |
| `/token/refresh`                 | `200`, access session and rotated refresh cookie   |
| `/logout`                        | `200`, success envelope and cleared refresh cookie |

Core now also includes project, member, invitation, plan, payment/checkout, subscription, credit, and PayOS webhook controllers. See the [project controllers](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/project/controller) and [billing controllers](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/billing/controller). Public profile, paper, graph, curation, job, and administration controllers are still absent at this revision. Gateway and AI directories contain placeholders rather than runnable services. Core's [local Swagger documentation](../../SciGraphRAG-BE/README.md) is a development view; Harness `06-api-contract.yaml` remains authoritative.

The UI now follows the stable project/topic size bounds and keyword uniqueness, permission override effects with required reasons, and subscription lifecycle vocabulary. Invitations and member editing share permission controls; their catalog and defaults remain fictional until fetched from Core. Plan changes expose `NEXT_PERIOD` or `IMMEDIATELY`; immediate changes open the checkout preview because Core requires confirmed checkout. Cancellation exposes `atPeriodEnd` with an optional reason. Administrative subscription proposals follow the contract's four action types; those admin endpoints are not implemented in Core yet.

Success responses use `{ code, message, data }`, omitting `data` for approved empty results. Errors use `{ code, errorCode, message, path, timestamp, correlationId?, details? }`. Branch on `errorCode`; do not derive behavior from message text. Session responses contain an access token and user; the refresh token stays in its HttpOnly cookie.

Future browser integration must preserve memory-only access tokens, bootstrap refresh, one shared refresh for concurrent `401` responses, at most one retry, and server logout. Refresh and logout require a trusted Origin or Referer. Use the same hostname and scheme for frontend and Gateway; mixing `localhost` with `127.0.0.1` breaks the intended same-site cookie flow. Do not relax CORS or persist browser tokens to work around configuration errors.

## Resolve before connecting the corresponding authentication flows

1. **`SPEC_CONFLICT`: account status.** The Harness [database spec](../../Harness/docs/03-database.md) defines `LOCKED`; the [API `UserStatus` schema](../../Harness/docs/06-api-contract.yaml) uses `SUSPENDED`. The [workflow](../../Harness/docs/02-workflow.md) requires denying access to locked/disabled accounts. Backend [UserStatus](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/identity/enums/UserStatus.java) follows `LOCKED`. The team must approve a consistent vocabulary before frontend DTOs, status controls, or security mapping are connected.
2. **Registration validation differs from the public contract.** Contract password length is 8–128 and display name is at most 100. Backend [RegisterRequest](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/identity/dto/request/RegisterRequest.java) requires at least 12 password characters and permits display names up to 200. Other auth request DTOs omit some contract size bounds. Resolve producer validation against the approved contract before mirroring it in forms.
3. **Google sign-in needs an inactive-account regression check.** In [AuthApplicationServiceImpl](../../SciGraphRAG-BE/core-service/src/main/java/com/scigraphrag/core/modules/identity/service/impl/AuthApplicationServiceImpl.java), Google sign-in reuses an existing identity and issues a session without the `ACTIVE` check present in local login and refresh. Source inspection found no later status check in session issuance. The backend owner should verify locked/disabled accounts cannot obtain a new session. This finding was not exercised against a running backend.

These issues do not prevent reviewing the offline UI. This frontend change does not choose a resolution or change backend behavior.

## Scope of later feature integration

- **Project context:** paper, graph, answer, and curation APIs are project-scoped. Add project/member context before replacing corpus-only previews with remote data. Answers also require the appropriate ready build. A corpus selector alone does not establish authorization or readiness.
- **Role scopes:** system roles are `RESEARCHER` and `ADMIN`; project roles are `OWNER`, `RESEARCHER`, and `CURATOR`. The three demo interfaces are preview modes. Admin does not automatically gain access to scientific project data.
- **User editing:** the contract defines listing users and changing account status, but no public role-assignment or general edit-user endpoint. The current role-edit dialog remains an explicit design preview; do not invent an endpoint to connect it.
- **OTP timing:** derive verification expiry and resend availability from `expiresAt` and `resendAvailableAt` returned by Core.
- **Transport and forms:** keep endpoint functions in the owning feature, HTTP in the shared Axios client, remote state in TanStack Query, and form state in Ant Design Form. Use manual DTOs with neutral contract fixtures; do not import backend runtime classes or treat generated Swagger as the contract.

Connect authentication after Gateway and the discrepancies above are resolved, then project context and the corresponding public feature APIs as they become available. Keep demo feedback clearly labeled until each operation is implemented and verified through the public boundary.
