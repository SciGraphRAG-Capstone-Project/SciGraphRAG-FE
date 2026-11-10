# FE / backend alignment

The Harness owns intended behavior. Last reviewed on 10 November 2026 against Harness `c67cef6`, backend `9914b53` and frontend `4607b8f` plus its working-tree fixes. The HTTP authority is Harness `docs/06-api-contract.yaml` (`2.5.0-draft`); backend code and generated Swagger are implementation evidence, not permission to change the approved contract.

The FE uses Axios exclusively through the public Gateway origin, with credentials enabled for the HttpOnly refresh cookie. Access tokens stay in memory. Concurrent 401s share a refresh attempt and each request retries once at most. Failed refresh clears the session. Query caches are isolated at sign-in/sign-out and private Project descendants are removed after access is denied. Form state uses Ant Design Form; remote state uses TanStack Query. Command retries retain the idempotency key for an unchanged uncertain attempt.

Wire DTOs live in the relevant FE feature/entity modules. No backend runtime code is imported. The `src/mocks` adapter is development/test infrastructure, not a production fallback. It models neutral contract outcomes; scientific results and operational progress are fictional.

Before enabling a real backend, verify Gateway CORS/cookie settings, approved PDF rights text/version and upload size, Google client/origins, stable test seeds, exact wire envelopes/DTOs and the pending contracts in [implementation status](frontend-harness-status.md). Run integration acceptance against that environment. A passing mock suite does not prove backend authorization, scientific validity or real worker cancellation safety.

## Integration handoff

The current backend implements local registration/OTP, multi-session authentication and Project lifecycle operations. Direct Core diagnostics verified login, refresh rotation, Project create/edit/recycle, permanent-delete acceptance and 17 session/revocation checks. A dedicated local Researcher account was verified; credentials remain in ignored local configuration. These checks are a dated local snapshot, not browser acceptance through Gateway.

| Dependency                     | Evidence and next action                                                                                                                                                                                               | Owner                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Public Gateway                 | Documented by Harness, but the checked-out `gateway-service` contains only a README. Confirm its runnable branch/environment and browser-accessible origin. `LOCALSTACK_GATEWAY_PORT` belongs to the storage emulator. | BE-PAPER                |
| Profile                        | `GET/PATCH /api/v1/users/me` have no controller in this checkout. An authenticated GET returned 500 with `NoResourceFoundException`; implement the declared provider and safe missing-route errors.                    | BE-CORE                 |
| Admin account list             | Status-change/delete providers exist; `GET /api/v1/admin/users` is absent.                                                                                                                                             | BE-CORE                 |
| Browser command headers        | Direct Core preflight omitted `Idempotency-Key` from allowed headers. Verify credentialed CORS, cookie forwarding and command preflights through Gateway; retain the FE header.                                        | BE-PAPER / BE-CORE      |
| Registration constraints       | Harness requires password minimum 8 and display-name maximum 100; Core DTO/generated OpenAPI use 12/200. Reconcile against the approved contract.                                                                      | BE-CORE / Harness owner |
| Activate/Restore               | Core implementations exist, but readiness, restore and in-flight semantics remain unresolved under `MSR-PRJ-LIFE-01`. FE controls stay unavailable.                                                                    | BE-CORE / Harness owner |
| Google linking                 | Core adds `/api/v1/auth/google/link`, which the authoritative contract does not declare. Approve the public challenge/linking flow before adding its FE client/UI.                                                     | BE-CORE / Harness owner |
| Paper and scientific providers | Paper/graph/job controllers and AI runtime are absent from this checkout. UI remains mock-verified; approved PDF rights statement/version/limit are also needed.                                                       | BE-PAPER / BE-AI        |

After permanent-delete returned 204, the `PURGED` Project remained readable and listed. An exploratory diagnostic expected 404 and failed that assumption. Harness permits retention but does not clearly settle post-purge read/list visibility; request owner confirmation rather than hiding rows or changing the FE contract.

Ownership transfer/recovery, advanced Library filters, Q&A clarification and Finding-save references still need their declared contracts. F17 Communities and F26 Export remain closed. See the [contract gaps](frontend-harness-status.md#contracts-and-decisions-still-needed).

The next integration step is the opt-in [live browser smoke test](live-browser-verification.md), followed by disposable Project mutations, permission failures and idempotency checks. Confirm a public Gateway origin, matching frontend/cookie hostnames and credentialed CORS first. If it uses a different database, provision a verified dedicated account there. FE development can continue with Harness/MSW while this environment is prepared.
