# Research workspace design

The interface supports scientific literature work: collect papers, monitor processing, build a graph, inspect evidence, ask grounded questions, discover candidate connections, and review assertions. Source provenance, uncertainty, permissions and historical validity remain visible. The 8 November 2026 redesign follows Harness `bb03259` without changing API payloads or adding business rules.

## Color and hierarchy

Forest green identifies primary actions and research navigation. Neutral surfaces keep papers, excerpts and answers readable. Blue carries information; amber signals review or uncertainty; red marks failures and destructive actions. Status labels and icons accompany color, and graph relations use solid/dashed lines as well as a legend.

`src/app/providers/palette.ts` defines the light/dark palettes. `AppProviders.tsx` applies them to Ant Design and shared CSS variables. Explicit theme choices persist locally; otherwise the interface follows the system preference. Primary-button text changes with the theme to preserve contrast. Metadata and provenance use the shared readable secondary text color.

Page titles establish context, compact notices explain constraints, and primary actions sit beside the relevant task. Project lifecycle controls sit under **Project settings**; project metadata remains directly editable from the overview header when permitted.

## Navigation and layouts

- Navigation groups Workspace, Sources & processing, Research, Collaboration and Administration. Collapsed items retain named icons and working targets.
- The project overview presents permission-aware entry points through the research workflow. Current Project and role remain visible; mobile navigation includes a Project switcher.
- Paper and Project lists use compact row metadata on small screens. Wider operational tables retain contained scrolling where their columns are needed.
- The graph places source inspection beside the canvas on large screens and in a drawer on smaller screens. Entity/relation lists provide keyboard alternatives to canvas interaction.
- Q&A uses a constrained reading width and numbered source cards. Discovery preserves server scores and ranking while showing each path as a readable sequence.
- Scientific review places evidence beside the queue on wide screens and above it on smaller screens. Findings keep historical snapshots distinct from current validity.
- Administration keeps Domain metadata separate from versioned Ontology definitions. Drafts expose editing/publication controls; published definitions remain readable with status controls. Audit filters and restoration stay together through deletion-history links. Restoration explicitly returns an account to Suspended and leaves activation to a separate review.

## Shared presentation

Use `StatusTag` for readable status labels with semantic colors/icons, and `displayLabel`/`displayDate` for presentation of wire values. Retain original codes in requests and data attributes. `RecordedValue` renders structured qualifiers and snapshots as safe React text, with raw nested data available when needed. `SourceEvidence` provides consistent paper links and excerpts.

Keep pending, empty, denied and failed states distinct. Explain unavailable actions without inventing endpoints or readiness rules. Research changes still require an Active Project and the server-provided effective permission; System Admin status does not grant private Project access.

## Verification

Browser regressions cover collapsed navigation, mobile Project switching, persisted/system themes, rendered primary-button and metadata contrast, and the existing research and role-isolation journeys. The report capture tool checks viewport dimensions, horizontal page overflow and browser exceptions across desktop/mobile and selected dark screens. These checks support the review; they are not a complete accessibility certification or real-backend acceptance.

See [implementation status](frontend-harness-status.md) for current check results and [report screenshots](report-screenshots.md) to regenerate the gallery.
