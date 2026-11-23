# Frontend package diagram

Prepared on **17 November 2026**, reviewed again on **19 November 2026** for the SET490 project report. This is a UML package view of the existing frontend source, with a second view for direct feature reuse. It describes package structure and dependency direction; it does not claim that every backend provider or scientific workflow is available.

## Baselines and ownership

| Reference         | Baseline                                                     | Relevance                                                                                    |
| ----------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Frontend          | `cfae293`, `dev`                                             | Existing packages and actual static/lazy imports.                                            |
| Harness           | `4a4c9de`, `dev`                                             | Approved structure `1.8`, architecture `4.9`, features `5.6`, public contract `2.5.1-draft`. |
| Backend           | `7ef51fa`, `dev`                                             | CORS header correction and localhost defaults; a reference, not a frontend package.          |
| Concern owner     | `Harness/docs/07-codebase-structure.md`, sections 3–4 and 11 | Feature-oriented layout, public feature surfaces, shared transport and import direction.     |
| Related decisions | `STRUCT-D04`, `ARCH-D01`, `ARCH-D02`, `ARCH-D21`, `ENG-D10`  | Frontend structure, public network boundary and memory-only access token.                    |

The 19 November review adds report contributions and a separate screen-flow diagram. The package drawing remains unchanged because the current imports still match it. No application behavior, backend source, Harness requirement or task status is changed. The screenshot tool now accepts an explicit Harness baseline instead of reporting an obsolete hardcoded commit. Existing uncommitted documentation is preserved.

## Editable source and report views

Open [frontend-package-diagram.drawio](frontend-package-diagram.drawio) with draw.io / diagrams.net. The file contains native editable package shapes, text and connectors, not a flattened image.

1. **Frontend package overview** is the main figure for the report. It shows `app`, the existing `pages` package, all nine product feature packages, `entities`, `shared` and the development/test `mocks` adapter. The app's direct entity/shared dependencies are routed outside the feature group to avoid crossing its contents.
2. **Feature package dependencies** is a supporting figure. It shows all four direct feature-to-feature relationships found in the current checkout. Use it when explaining feature reuse; it keeps those connectors out of the overview.

The nine actual feature directories are `auth`, `profile`, `project`, `paper`, `job`, `graph`, `curation`, `findings` and `admin`. Q&A and hidden-path discovery belong to `graph`; membership/invitations belong to `project`; Domain/Ontology and audit belong to `admin`. They are not invented peer packages. `pages` currently contains `NotFound.tsx`; most routed screens remain inside their feature packages and are composed by `app/router`.

Only folders that exist are drawn. Approved template slots such as `shared/api/generated` are omitted because they have no current implementation directory. `entities/project` contains client types, access helpers and Project context; `entities/paper` contains paper DTO types. These are client representations, not backend persistence entities.

## Reading the notation

- A tabbed folder represents a UML package. Nested folders show ownership; a container's name is placed on its tab.
- A dashed line with an open arrowhead points **from the dependent/client package to the package it uses**. The main view shows selected aggregate dependencies; it is not an exhaustive file-import graph.
- Captions describe each package's responsibility. Edge labels identify the reused API/component; they are not HTTP requests or runtime sequence messages.
- Ordinary dependency arrows are used. JavaScript/TypeScript imports are not automatically UML package `«import»`, `«access»` or `«merge»` relationships. Use-case `«include»`/`«extend»` relationships do not apply here.
- External framework packages, backend internals, data stores and test suites are omitted. `mocks` is explicitly marked development/test only. Bootstrap imports it conditionally from `main.tsx`; the product feature packages do not depend on it.

Notation follows the team's selected [UML package diagram reference](https://www.uml-diagrams.org/package-diagrams.html) and [dependency notation](https://www.uml-diagrams.org/dependency.html). Those references define the symbols; local source and current Harness define the project content.

## Trace of the four feature dependencies

| Client → supplier  | Evidence in current source                                                                                      | Reuse shown                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `profile → auth`   | `src/features/profile/components/Profile.tsx` imports the `auth` public surface.                                | Account/session API, auth context and Google connection UI. |
| `job → paper`      | `src/features/job/components/Builds.tsx` imports the `paper` public surface.                                    | `paperApi` and `paperKeys` for selecting build input.       |
| `curation → graph` | `src/features/curation/api.ts` and `components/CurationWorkspace.tsx` import the `graph` public surface.        | Evidence types, API/query keys and source evidence UI.      |
| `graph → findings` | `src/features/graph/components/ResearchWorkspace.tsx` and `Discovery.tsx` import the `findings` public surface. | `SaveFindingButton`.                                        |

`project` and `admin` have no direct import of another product feature in this checkout. They still use lower-level packages. The main figure aggregates the app's feature composition and the features' shared/entity usage; it does not imply every feature imports every entity.

## Effect of the latest pulls

- Harness `4a4c9de` removes **F17 Community Detection and Trend Summary** from active scope and removes `MSR-F17-01`. It is not drawn as a feature, subpackage or planned capability. It was never a separate frontend feature directory, so the count stays at nine. The subsequent [FE pull alignment](../pull-alignment-2026-11-17.md) removes the old `communities` placeholder routes and metadata; that cleanup does not change this package structure or its dependency arrows.
- Backend `7ef51fa` includes `8206bd1`, which adds `Idempotency-Key` to `AuthCorsConfiguration.allowedHeaders`. Its regression test checks the header on an approved credentialed preflight. Commit `aa1d461` aligns local URLs with `localhost`. These changes do not change frontend package dependencies or require removing the command header from FE.
- The subsequent [17 November pull-alignment report](../pull-alignment-2026-11-17.md) records a real credentialed preflight accepting `Idempotency-Key` and 2/2 local-Core browser checks. This supersedes the earlier source-only CORS note. The 19 November task checks documentation and mocked UI captures; backend runtime tests are not rerun. Google provider investigation remains with the OAuth/backend owners as requested.
- Network access stays centralized in `shared/api/client` against the approved public `/api/v1` contract. A local Core alias used for development does not establish that Gateway deployment is complete. No direct AI/Worker/database/storage dependency is drawn.

## 19 November report review

DOC-17 reuses both package pages in the Report 4 contribution. A fresh TypeScript source scan checks **88 source files, nine feature directories and the same four cross-feature dependencies**, all through public feature surfaces. No arrow, package or ownership correction is required. The detailed route/component/API tables belong in the accompanying report, keeping this diagram at package level. Use a landscape page and the full-resolution PNG/PDF so the overview text remains legible. Screen-flow navigation is supplied separately in [frontend-screen-flows.drawio](frontend-screen-flows.drawio); navigation arrows are not package dependencies.

## Verification and outputs

The diagram is checked against a TypeScript import scan of the current source, including lazy imports. The source XML is parsed and checked for unique cell IDs and valid parent/edge references. Both pages are opened and exported by the installed **draw.io 32.6.1**, and their PNG previews are visually reviewed. The PDF is checked to contain two pages. Markdown formatting and `git diff --check` are run for this documentation change; application tests are not rerun because application code is unchanged.

Generated SVG/PNG/PDF exports and the import audit remain ignored under `artifacts/frontend-package-diagram/`. Keep the `.drawio` and this Markdown in version control; use the generated PNGs in the report and the PDF for review. No environment values, credentials or account data are included.

The destination folder is [Capstone-final / DIAGRAM](https://drive.google.com/drive/folders/1rqXvMd-UGRS-1KdJFhH-TvH__QNqookq), discovered alongside the team's existing Context and Use Case files. No existing Drive diagram or sharing setting is replaced.

Uploaded through the Google Drive connector on 17 November 2026. Each new file was read back to verify its name, MIME type, byte count and destination parent. The existing three diagram files remain in the folder.

| Drive file                                                                                                               | Use                              |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| [Frontend_Package_Diagram.drawio](https://drive.google.com/file/d/1OAmUDBdXKF7ffl4RKrIsVEikjVoHdwu6/view?usp=drivesdk)   | Editable source with both pages. |
| [Frontend_Package_Diagram.pdf](https://drive.google.com/file/d/1joLrWkPs6Qk1CMVIqvJ05ysB5hvG18Sv/view?usp=drivesdk)      | Two-page review copy.            |
| [Frontend_Package_Overview.png](https://drive.google.com/file/d/1059FVuONnhbhqxj-0tq7z3dea95df9Ms/view?usp=drivesdk)     | Main report figure.              |
| [Frontend_Feature_Dependencies.png](https://drive.google.com/file/d/1wrNl06q--cXo1rWE82exjeuCMfTrnVHB/view?usp=drivesdk) | Supporting dependency figure.    |
