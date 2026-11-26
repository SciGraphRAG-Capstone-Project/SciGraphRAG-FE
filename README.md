# SciGraph frontend

React/TypeScript implementation of the SciGraphRAG research workspace. FE-WEB owns the application shell, API client, mocks and UI. Alignment reviewed on 25 November 2026 against sibling Harness `f656003` and backend `d09dd26`, HTTP contract `2.5.1-draft`.

## Run locally

Use Node 22.12+ and npm with the committed lockfile.

```powershell
npm.cmd ci
npm.cmd run dev:mock
```

Open http://localhost:5173. MSW uses fictional, in-memory records that reset on reload. Development-only accounts are `owner@demo.scigraph.test`, `researcher@demo.scigraph.test`, `curator@demo.scigraph.test` and `admin@demo.scigraph.test`, with password `Research123!`. The synthetic registration OTP is `123456`. These are not backend credentials or evidence of real provider integration.

For the real Gateway, copy `.env.example` to the ignored `.env.local`, configure public values and run `npm.cmd run dev`. Use FE `http://localhost:5173` and Gateway `http://localhost:8080` consistently with the local Strict refresh cookie. Mocking is disabled in production builds, including builds made with `--mode mock`.

All business requests use the central Axios client and Gateway `/api/v1/**`. Never put Core/AI service credentials or backend `.env` values into frontend configuration. `VITE_*` values are public and embedded at build time.

Google sign-in requires a public Google web client ID matching the backend's trusted audience and a configured frontend origin in Google Console. Profile supports explicit Google linking for an authenticated account. Matching email alone does not link identities. Mock Google credentials do not test Google token verification.

PDF upload sends only the file. Successfully uploaded Papers are downloadable by active Project members under `PAP-CONTENT-01`; no rights-statement configuration is needed. Configure the optional public upload byte limit when supplied by the owners; backend validation remains authoritative.

## Features and boundaries

- Private Project lifecycle, membership, email invitations and permission overrides.
- Direct Project Paper Library with four input methods: PDF upload, DOI, arXiv ID and keyword/year-range search with explicit candidate selection. Batch progress/cancellation, provenance, source rights and processing history use their approved contracts.
- OWNER-initiated Full Builds from selected READY Papers. Build mode comes from the active-build endpoint independently of history pagination. The server remains responsible for conflict checks and safe activation.
- Graph/evidence exploration, citation-grounded Q&A, ranked hidden paths, five restricted curation actions and historical Finding views.
- Account/profile/session controls; Admin account status/deletion/restoration, Domain/Ontology management, audit filters and visible jobs. System Admin does not inherit access to private Projects.
- Responsive navigation, light/dark themes, loading/error/denied/empty states and keyboard alternatives to graph interaction.

The current Harness defines **84 public HTTP operations**, including Admin; local Core at `ddb6651` publishes **66** through Gateway. Publication does not establish successful feature acceptance. Paper Library/content and batch create/read/cancel were exercised on 25 November, including file-only upload and Curator download. The remaining scientific endpoints use contract mocks while their backend providers are unavailable. Remove/leave membership revocation, ownership-transfer acceptance and ontology draft update remain backend defects; provider search returned 503 and an empty multipart upload returned 500 in the latest review.

Save Finding is disabled pending a producer-provided `resultReferenceId`. Ownership transfer/recovery UI, export policy and job reconciliation retain their decision/provider restrictions. Plans, payments, subscriptions, AI credits, quotas, Topic Profiles, Corpus screens and Community/Trend analysis are outside the current UI scope.

## Structure

`src/app` composes providers, layouts and routes, lazily loading feature entry points; `src/pages` currently contains the fallback page. `src/features` owns business UI and clients, `src/entities` supplies shared domain types/context, and `src/shared` owns reusable UI, central transport and session handling. `src/mocks` supplies development fixtures and MSW handlers.

TanStack Query owns server state; Ant Design Form owns input/validation; React state owns temporary UI state. Project IDs belong in scoped query keys. Tokens stay in memory, while the rotating refresh credential is an HttpOnly cookie. Permission rendering improves UX; backend authorization is required for every protected operation.

## Verification

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit -- --coverage
npm.cmd run build
npm.cmd run test:e2e -- --workers=2
```

The regular browser suite starts a mock server. Real-Gateway tests use the separate commands below and never start MSW. Store dedicated test credentials only in ignored `.env.integration.local`: `FE_LIVE_GATEWAY_URL`, `FE_LIVE_EMAIL` and `FE_LIVE_PASSWORD`. Set `FE_LIVE_PROJECT_MUTATIONS=true` explicitly to enable disposable Project creation and cleanup.

```powershell
npm.cmd run test:e2e:live
npm.cmd run verify:api:live
```

The live browser suite tests login, cookie restoration and logout; opt-in Project coverage tests create/edit/member inspection/recycle/restore. The HTTP probe reads Core OpenAPI through Gateway `/v3/api-docs/core`. It records sanitized observations, including validation and authorization failures, and returns nonzero while checks fail. It does not send emails or change passwords. Negative-path observations are not successful feature acceptance.

`docs/`, `artifacts/`, coverage, build output and Playwright output stay ignored. Local review materials, when present, are `docs/api-reference.md` (all 84 contract operations and provider status), `docs/mentor-preparation.vi.md` (architecture and oral preparation) and `docs/fe-review-2026-11-25.md` (verification and outstanding issues). Share these files separately when needed; they are not included in a normal clone.

## Frontend container

Build with the browser-accessible public Gateway origin:

```powershell
docker build --build-arg VITE_API_BASE_URL=https://gateway.example.test -t scigraphrag-fe:local .
docker run --rm --name scigraphrag-fe --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 -p 127.0.0.1:4174:8080 scigraphrag-fe:local
```

Replace the example origin with the deployed Gateway. The image runs unprivileged Nginx, serves nested React routes and exposes `/healthz` for the static server. Deploy the Gateway separately with trusted origins, TLS and suitable cookie settings. A web-server healthcheck does not verify API/AI readiness.

Optional public build arguments match `.env.example`: `VITE_GOOGLE_CLIENT_ID` and `VITE_UPLOAD_MAX_BYTES`. Rebuild when these values change; Docker runtime environment flags do not rewrite compiled Vite configuration. Do not pass backend `.env` to the frontend build.
