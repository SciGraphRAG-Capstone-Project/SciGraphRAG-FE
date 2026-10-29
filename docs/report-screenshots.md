# Report screenshots

The report capture script produces original PNG screenshots of the current UI, an HTML gallery, an English caption index, a desktop PDF overview, and a capture manifest. It preserves visible preview labels and uses only the frontend's fictional sample data. No API integration or application behavior is changed.

Start the local preview in one terminal:

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 4173 --strictPort --configLoader runner
```

Capture in a second terminal:

```powershell
node scripts/capture-report.mjs
```

The default output is `artifacts/report-screenshots/2026-10-28/`. Screens use stable `SC-01` through `SC-38` IDs; dialogs and alternative states use `ST-*` IDs. Desktop captures use a 1440 × 1000 viewport and mobile captures use 390 × 844, both at 2× pixel density. Pages are captured in full; modal screenshots use the viewport to preserve fixed overlay framing.

Open `index.html` to browse and filter the gallery. `captions.csv` maps the figure IDs to report captions, routes, feature IDs, and PNG paths. `screen-overview.pdf` is a printable desktop thumbnail index. Insert the original PNG files into the report for full-resolution figures.

Optional arguments:

```powershell
node scripts/capture-report.mjs --origin=http://127.0.0.1:4173 --output=artifacts/report-screenshots/new-capture
node scripts/capture-report.mjs --only=ST-08,ST-29
```

Reusing a generated output folder updates the selected captures and regenerates its index. An unrelated manifest is rejected. The capture manifest records dimensions, SHA-256 hashes, browser errors, blocked external/API requests, and capture failures. A capture failure produces a nonzero exit status.

The generated assets are intentionally excluded from Git and source formatting. Keep the screenshot package with the report deliverables. They document the UI preview, including its limitations; they do not establish working authentication, scientific processing, payment execution, or backend transitions.
