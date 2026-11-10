# Real Gateway browser verification

`npm run test:e2e` uses fictional MSW fixtures. `npm run test:e2e:live` is a separate, opt-in smoke test against an existing public Gateway. It starts only the frontend, with MSW disabled and browser service workers blocked. It refuses to reuse a running development server.

Provide these process environment variables through your local shell or CI secret settings:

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

This smoke test is part of `REL-404` preparation. Passing it does not close scientific workflow acceptance, the complete accessibility matrix, or `REL-405` release approval. Provider authorization, permission changes, idempotency preflights, logout-all and real ingestion/build/research flows need further tests against an environment where those providers are available.

No live result has been established for the checked-out backend. The Gateway runtime, missing providers and contract decisions are listed in [the integration handoff](backend-alignment.md#integration-handoff).
