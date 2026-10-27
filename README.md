# SciGraph frontend

A React and TypeScript frontend for inspecting scientific papers, following source evidence, and exploring connections across a research collection. This phase provides a runnable visual prototype and a foundation for later backend integration.

The application follows the frontend stack and feature boundaries in the sibling `Harness` repository: React, Vite, strict TypeScript, Ant Design, Cytoscape.js, Axios, and TanStack Query. UI components are written in `.tsx`; `index.html` is Vite's normal entry document, and `src/main.tsx` starts the React application.

## Run locally

Use Node.js 22.12 or later and npm. Open a terminal in the `SciGraphRAG-FE` repository root.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. Vite stops if that port is occupied so the origin does not silently change. On macOS/Linux or Command Prompt, `npm` can be used in place of `npm.cmd`.

The visual prototype works without a backend. All papers, passages, answers, graph connections, and saved research entries are clearly labeled fictional examples. Import dialogs only preview local selections; no files or arXiv identifiers are uploaded or fetched.

To preview a production build:

```powershell
npm.cmd run build
npm.cmd run preview
```

## Screen previews

The complete UI inventory and F01–F26 mapping are in [frontend design coverage](docs/ui-coverage.md). The original screens below are joined by authentication, profile, projects/topic profiles, membership/invitations, billing/credits, corpus management, paper validation/lineage, build/job tracking, communities, discovery, exports, review creation, and commercial administration. All remain offline previews.

| Route                  | Screen                                                                                                                                     | Component                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `/workspace`           | Research workspace with example questions, answer citations, evidence passages, supporting paths, conversation history, and preview states | `src/features/graph/components/ResearchWorkspace.tsx` |
| `/papers`              | Searchable paper library, corpus filter, metadata drawer, and sample PDF/arXiv import dialog                                               | `src/features/paper/components/PaperLibrary.tsx`      |
| `/graph`               | Interactive Cytoscape graph with source inspection, search, filters, and graph controls                                                    | `src/features/graph/components/GraphExplorer.tsx`     |
| `/saved`               | Prepared saved research examples                                                                                                           | `src/features/graph/components/SavedResearch.tsx`     |
| `/curation`            | Curator review queue with corpus, issue type, and status filters                                                                           | `src/features/curation/components/ReviewQueue.tsx`    |
| `/curation/review/:id` | Source comparison, canonical names, aliases, and decision confirmation                                                                     | `src/features/curation/components/ReviewDetail.tsx`   |
| `/admin/users`         | User records and an edit-user preview dialog                                                                                               | `src/features/admin/components/UserManagement.tsx`    |
| `/admin/monitor`       | Processing jobs, progress, and safe error details                                                                                          | `src/features/admin/components/SystemMonitor.tsx`     |
| `/admin/settings`      | Workspace preferences with separate advanced configuration                                                                                 | `src/features/admin/components/Settings.tsx`          |

The shared shell supports role-specific sidebar navigation, responsive layouts, and light/dark themes. The temporary demo role selector opens Researcher, Project curator, and Admin views. It does not authenticate a user or grant access. Curator represents a project role; account roles remain Researcher and Admin.

Workspace controls let reviewers inspect empty, loading, error, populated, and insufficient-evidence presentations. Local preview changes are not persisted to a server. Review decisions, user edits, and settings show explicit preview feedback and do not change backend records.

## Source map

```text
src/
  app/
    layouts/          Application shell and navigation
    providers/        Ant Design theme and TanStack Query providers
    router/           Routes and loading boundaries
    styles/           Shared theme, typography, and spacing
  entities/           Fictional records and session preview state for projects, corpora, profiles, offers
  features/
    admin/            Accounts, commercial administration, reconciliation, monitor, settings
    auth/             Sign-in, registration, email verification
    billing/          Plans, checkout, subscription, credits, payments
    corpus/           Collection management and source membership
    curation/         Review creation, queue, source comparison, decision proposals
    graph/            Workspace, explorer, communities, discovery, exports, saved research
    job/              Build snapshots, readiness, project jobs, recovery previews
    paper/            Paper library, import, source detail, topic validation, lineage
    profile/          Account profile and sign-out preview
    project/          Project lifecycle, topic versions, members, invitations, permissions
  pages/              Route-level fallback screens
  shared/
    api/client/       Gateway HTTP client and safe errors
    components/       Page headings, preview surfaces, feedback, statistics
  main.tsx            React entry point
tests/
  integration/        Test environment and boundary tests
  e2e/                Playwright browser scenarios
```

Sample content lives apart from screen components in `src/entities/paper/demo.ts` and `src/features/graph/model/`. Each feature exposes its supported imports through `index.ts`. Keep new business workflows in their owning feature rather than moving them into shared components.

## Backend integration boundary

`.env.example` documents the public Gateway origin. Copy it to `.env.local` only when local configuration is needed; never put secrets in a `VITE_*` variable.

The shared Axios client uses `VITE_API_BASE_URL`, defaulting to `http://localhost:8080` as a future Gateway example. Core defaults to port `8080` in the local setup; `gateway-service` has no runnable implementation yet. Core's local Swagger URL is for developer inspection. Keep browser integration deferred until a public Gateway is available.

Requests must use full public paths such as `/api/v1/projects`. The client rejects other paths and arbitrary origins, applies a bounded timeout, enables credentialed requests, and exposes safe errors. For `422 VALIDATION_ERROR`, it also preserves bounded `field`/`reason` details for future form feedback, discarding rejected values and transport internals. Feature forms must match known fields and render feedback as text. Browser components must not call internal AI endpoints or create separate transport clients.

The backend's configured frontend origin defaults to `CORE_WEB_ORIGIN=http://localhost:5173`. Future Gateway CORS and cookie-origin settings must allow that exact origin. Keep the same hostname and scheme across the frontend and Gateway for the planned `SameSite=Strict` cookie flow; `localhost` and `127.0.0.1` are different hosts. Playwright's `127.0.0.1:4173` server is for offline UI tests.

Feature endpoint functions will use this shared client. TanStack Query owns remote data and loading/cache/mutation state; Ant Design Form owns interactive form state. The current screen examples use local demo data and do not represent working API integration.

Real sign-in, in-memory access-token handling, cookie refresh, coordinated `401` recovery, and server authorization remain integration work. The current client deliberately strips caller-supplied authorization headers. Do not add browser token storage or treat preview navigation as an access-control boundary.

See [backend alignment notes](docs/backend-alignment.md) for the checked repository revisions, implemented authentication routes, and contract discrepancies to resolve before connecting the frontend.

## Checks

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:unit -- --coverage
npm.cmd run build
```

Install Playwright's browser once, then run the browser scenarios:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright starts a local Vite server automatically on port `4173`. Stop any unrelated process using that port before running browser tests. The default reporters print terminal output; coverage also writes LCOV data under `coverage/`. Browser failures may retain traces under `test-results/`. Generated reports, build output, local environment files, and dependencies are excluded from version control.

Use `npm.cmd run format` to apply repository formatting. Keep `package-lock.json` as the single dependency lockfile and use `npm.cmd ci` for a reproducible installation. Backend integration and deployment validation are separate from this UI prototype.

The production build currently reports Vite's warning for a large shared UI chunk. Routes and the graph renderer load separately; bundle profiling remains work for deployment preparation.
