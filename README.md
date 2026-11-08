# SciGraph frontend

React/TypeScript FE-WEB implementation aligned with the sibling Harness at `bb03259` (7 November 2026). Scope: the application shell, Gateway client, mocks and UI in this repository. Backend repositories are not modified.

## Run

Use Node 22.12+ and npm.

```powershell
npm.cmd ci
npm.cmd run dev:mock
```

Open http://localhost:5173. The mock adapter uses fictional records in memory and resets on full reload. Sign in with `owner@demo.scigraph.test`, `researcher@demo.scigraph.test`, `curator@demo.scigraph.test` or `admin@demo.scigraph.test`; all use `Research123!`. Registration uses synthetic OTP `123456`. These credentials exist only in the development adapter.

For a real Gateway, copy `.env.example` to `.env.local`, configure its public origin, then run `npm.cmd run dev`. Requests go only through `/api/v1/**`. Mocking is disabled in production builds, including builds made with `--mode mock`. Browser authorization is a UX gate; the server must enforce all access decisions.

Configure the approved upload statement/version before PDF upload. Configure a Google web client ID before Google sign-in. Guided account linking remains blocked pending its challenge contract; the FE never links accounts based on matching email.

## Current behavior

- Private Projects, lifecycle controls, membership, seven-day email invitations and customizable permission overrides.
- Direct Project Paper Library, five source inputs, explicit candidate selection, bulk progress/cancellation, content rights, provenance and processing history.
- OWNER-only selected-paper Full Builds, automatic activation status and bounded job polling.
- Graph/evidence exploration, grounded Q&A, server-ranked hidden connections, five restricted curation actions and immutable historical Finding views.
- Account/profile/session controls, Admin account management, read-only Domain catalog and visible jobs. System Admin does not inherit access to private Projects.
- Research-focused navigation, responsive paper lists, a graph source inspector, readable scientific statuses, loading/error/denied/empty states, keyboard alternatives to graph interaction, and persistent light/dark themes.

Plans, payments, subscriptions, AI Credits, quotas, Topic Profiles and Corpus screens have been removed. Community analysis and graph exports stay closed pending their Harness decisions. Remaining contract gaps and verification limits are recorded in [implementation status](docs/frontend-harness-status.md).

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

See [UI design](docs/ui-design.md), [screen coverage](docs/ui-coverage.md), [backend alignment](docs/backend-alignment.md), [screenshot instructions](docs/report-screenshots.md), and the original [alignment plan](docs/frontend-harness-alignment-plan.md).
