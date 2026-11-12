# Real Gateway browser verification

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

The same opt-in permits `npm run verify:api:live`, a separate HTTP diagnostic that inventories local Swagger and calls each currently published operation with safe success/denial scenarios. It creates and cleans up a unique Project, sends no emails, does not change existing membership, and tests Admin/logout-all operations only for denial. It writes sanitized statuses to ignored `artifacts/live-api-verification/api-probe.json` and returns nonzero for observed gaps. This is not a browser CORS substitute or complete endpoint acceptance.

Live tests disable persisted test output, traces, video, screenshots and failure page snapshots. Do not enable reporters or attachments that save real credentials, response bodies, cookie/storage state or account details.

This smoke test contributes to C1 and `REL-404` preparation. Passing it does not close scientific workflow acceptance, the complete accessibility matrix, or `REL-405` release approval. Provider authorization, successful multi-user changes, logout-all and ingestion/build/research still need further acceptance.

The [12 November live API status](live-api-status.md) records a passing Auth browser smoke test and the failing command CORS gate against the local Core process on port 8080. Gateway runtime and provider gaps remain in [the integration handoff](backend-alignment.md#integration-handoff).
