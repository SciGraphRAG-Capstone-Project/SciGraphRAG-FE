# Real Gateway browser verification

Current local-Core run, **17 November 2026**: backend `7ef51fa` passes the real Auth and disposable Draft journeys **2/2**, including corrected `Idempotency-Key` CORS. Profile, registration constraints, active Domain readiness and missing providers remain in [the current pull report](pull-alignment-2026-11-17.md). Google investigation is deferred. The results below retain their original dates; local Core acceptance does not establish deployed Gateway acceptance.

Latest local-Core supplement, **16 November 2026**: a separate isolated two-browser check verified logout-all against an unused local Researcher fixture. Both old access tokens and refresh sessions were rejected, the other browser returned to login on reload, a new login/refresh succeeded, and cleanup left no active fixture sessions (**17/17 checks**). This is additional evidence beyond the default smoke test below; it is not a real-Google-credential acceptance run or a deployed Gateway check. See [the current handoff](backend-handoff-2026-11-16.md) for remaining Profile/CORS/provider limits and the user's reported Google success.

`npm run test:e2e` uses fictional MSW fixtures. `npm run test:e2e:live` is a separate, opt-in smoke test against an existing public Gateway. It starts only the frontend, with MSW disabled and browser service workers blocked. It refuses to reuse a running development server.

Provide these process environment variables through your local shell or CI secret settings:

For local runs, the configuration also loads an existing ignored `.env.integration.local`. Keep the account email/password there instead of putting them in a command or chat. Explicit process environment variables take precedence.

| Variable              | Value                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `FE_LIVE_GATEWAY_URL` | Public Gateway origin, for example `http://localhost:8080`. No path or embedded credentials. |
| `FE_LIVE_EMAIL`       | Dedicated, active, verified Researcher account email.                                        |
| `FE_LIVE_PASSWORD`    | That test account's password.                                                                |

Then run:

```powershell
npm.cmd run test:e2e:live
```

The Gateway must allow the FE origin `http://localhost:5173` with credentials, route the declared `/api/v1/` APIs, and issue refresh cookies compatible with this browser setup. Use consistent hostnames and schemes; `localhost` and `127.0.0.1` have different cookie scope. The frontend port must be free. Use an isolated test environment and an account that other people are not using during the run.

The test checks password login, the private Project list, cookie restoration after reload, current-session logout, rejection of refresh after logout, and Gateway-only API routing. It does not create or delete Projects, change membership, or revoke sessions on other devices. Trace, video, screenshots and stored authentication state are disabled for this suite so the FE runner does not save login payloads or tokens. Do not add real credentials to repository files or shell transcripts.

Set `FE_LIVE_PROJECT_MUTATIONS=true` to also run a disposable private Draft journey through creation, edit, member reads, recycle and restore. It requires the declared command headers to pass CORS and cleans up only the unique Project created by that test. Without that explicit setting, only the non-Project-mutating authentication smoke test runs; no critical scenario is silently skipped or claimed verified.

The same opt-in permits `npm run verify:api:live`, a separate HTTP diagnostic that inventories local Swagger and calls each currently published operation with safe success/denial/validation scenarios. It creates and cleans up a unique Project, sends no emails and does not change existing membership. Admin identifier-based mutations use nonexistent targets for denial checks; Domain creation uses a blank required code to avoid adding undeletable catalog data. Logout-all is tested only for unauthenticated denial. The diagnostic fails if published operations remain unobserved. It writes sanitized statuses to ignored `artifacts/live-api-verification/api-probe.json` and returns nonzero for observed gaps. This is not a browser CORS substitute or complete endpoint acceptance.

Live tests disable persisted test output, traces, video, screenshots and failure page snapshots. Do not enable reporters or attachments that save real credentials, response bodies, cookie/storage state or account details.

This smoke test contributes to C1 and `REL-404` preparation. Passing it does not close scientific workflow acceptance, the complete accessibility matrix, or `REL-405` release approval. Provider authorization, successful multi-user changes and ingestion/build/research still need further acceptance. Logout-all received the separate local fixture verification recorded above; the default smoke test itself does not perform global revocation.

The [live API status](live-api-status.md) preserves the earlier CORS correction/rollback and the current 17 November results. The upstream correction is now merged and both Auth and Draft commands pass against local Core. Gateway runtime and provider gaps remain in [the integration handoff](backend-alignment.md#integration-handoff); Google investigation is deferred by the team.

The latest backend `2d52a38` recheck also verifies the existing Admin account-list screen with real data, status filtering and reload. Use the user-selected `http://localhost:8080` API origin with FE `localhost:5173`: the supplied `127.0.0.1:8080` alias reaches Core, but the browser comparison returns refresh 401 without its Strict cookie. The localhost alias returns refresh 200, and the live Auth test passes. Workflow fixtures now exist; successful multi-user acceptance remains a separate run.
