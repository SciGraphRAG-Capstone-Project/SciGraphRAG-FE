# SciGraph frontend

React/TypeScript FE-WEB implementation aligned with the sibling Harness at `4a4c9de` (17 November 2026), HTTP contract `2.5.1-draft`. Scope: the application shell, Gateway client, mocks and UI in this repository. Backend repositories are not modified.

The Harness approves Admin Domain/Ontology lifecycle, account restoration and audit logs. These frontend screens are implemented; see [Admin implementation and verification](docs/admin-ui-implementation.md) for their provider limits and test evidence. The latest pull removes F17 Community/Trend analysis; its old URLs now return Page not found.

For current integration results and requested backend actions, send [the 17 November pull alignment report](docs/pull-alignment-2026-11-17.md). Command CORS now passes live checks; Profile, registration validation, catalog readiness and missing providers remain separate gaps. Google investigation is deferred as requested by the team.

## Run

Use Node 22.12+ and npm.

```powershell
npm.cmd ci
npm.cmd run dev:mock
```

Open http://localhost:5173. The mock adapter uses fictional records in memory and resets on full reload. Sign in with `owner@demo.scigraph.test`, `researcher@demo.scigraph.test`, `curator@demo.scigraph.test` or `admin@demo.scigraph.test`; all use `Research123!`. Registration uses synthetic OTP `123456`. These credentials exist only in the development adapter.

For a real Gateway, copy `.env.example` to `.env.local`, configure its public origin, then run `npm.cmd run dev`. Requests go only through `/api/v1/**`. Mocking is disabled in production builds, including builds made with `--mode mock`. Browser authorization is a UX gate; the server must enforce all access decisions.

Configure the approved upload statement/version before PDF upload. Configure a Google web client ID before Google sign-in. Active users can explicitly link a Google account from Profile through the protected `/api/v1/auth/google/link` contract. Google must verify the same email; matching email alone never links accounts. Ordinary mock tests use synthetic provider credentials and never contact Google.

## Frontend container

Build the web image with the **browser-accessible public Gateway origin**:

```powershell
docker build --build-arg VITE_API_BASE_URL=https://gateway.example.test -t scigraphrag-fe:local .
docker run --rm --name scigraphrag-fe --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 -p 127.0.0.1:4174:8080 scigraphrag-fe:local
```

Replace the example origin with your deployed Gateway. Open http://localhost:4174 for a local serving check; `/healthz` reports the web server's health. The image runs Nginx as an unprivileged user, serves nested React routes, revalidates HTML and caches hashed assets. It serves static UI only; deploy the Gateway separately with trusted frontend origins, appropriate cookie settings and TLS.

Vite configuration is embedded during the build, so rebuild the image when it changes. Optional public build arguments match `.env.example`: `VITE_GOOGLE_CLIENT_ID`, `VITE_UPLOAD_RIGHTS_STATEMENT`, `VITE_UPLOAD_RIGHTS_VERSION` and `VITE_UPLOAD_MAX_BYTES`. Obtain approved upload values before enabling uploads. Docker runtime `-e` flags do not change the compiled UI. Never pass the backend `.env` to the frontend build. The build context allowlist excludes local `.env` files, artifacts, dependencies and the development service worker; the runtime image contains only the built UI and static-server configuration.

## Current behavior

- Private Projects, lifecycle controls, membership, seven-day email invitations and customizable permission overrides.
- Direct Project Paper Library, five source inputs, explicit candidate selection, bulk progress/cancellation, content rights, provenance and processing history.
- OWNER-only selected-paper Full Builds, automatic activation status and bounded job polling.
- Graph/evidence exploration, grounded Q&A, server-ranked hidden connections, five restricted curation actions and immutable historical Finding views.
- Account/profile/session controls, Admin account status/deletion/restoration, Domain catalog editing, versioned Ontology drafts/publication, audit filters/pagination and visible jobs. System Admin does not inherit access to private Projects.
- Research-focused navigation, responsive paper lists, a graph source inspector, readable scientific statuses, loading/error/denied/empty states, keyboard alternatives to graph interaction, and persistent light/dark themes.

Plans, payments, subscriptions, AI Credits, quotas, Topic Profiles, Corpus screens and Community/Trend analysis (F17) have been removed. Graph exports stay closed pending the F26 Harness decision. Remaining contract gaps and verification limits are recorded in [implementation status](docs/frontend-harness-status.md).

## Checks

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd run test:unit -- --coverage
npm.cmd run test:e2e -- --workers=2
npm.cmd run build
```

Browser tests start the mock development server. They verify FE behavior with contract fixtures, not a deployed backend. Keep `artifacts/`, `coverage/`, `dist/` and Playwright output out of commits.

For the separate real-Gateway authentication smoke test, follow [live browser verification](docs/live-browser-verification.md). The command requires an explicit Gateway origin and dedicated account; it never starts MSW. See [backend alignment](docs/backend-alignment.md#integration-handoff) for the remaining integration dependencies.

The [current pull alignment report](docs/pull-alignment-2026-11-17.md) records HTTP observations for all 48 published Core operations on backend `7ef51fa`. Real browser Auth and disposable Draft journeys pass, including the corrected command CORS. Use `http://localhost:8080` with FE `localhost:5173` for the Strict refresh cookie. These local Core checks do not establish deployed Gateway or scientific workflow acceptance. The opt-in `npm run verify:api:live` probe provides sanitized success/denial/validation observations and returns nonzero while integration gaps remain.

The latest [verification results](docs/frontend-harness-status.md#verification-and-limits) distinguish the FE-101 Auth/Project verification from earlier FE-001 container checks.

See [UI design](docs/ui-design.md), [screen coverage](docs/ui-coverage.md), [backend alignment](docs/backend-alignment.md), [screenshot instructions](docs/report-screenshots.md), and the original [alignment plan](docs/frontend-harness-alignment-plan.md).
