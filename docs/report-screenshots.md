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

The default output is `artifacts/report-screenshots/YYYY-MM-DD/`, using the current date in Asia/Bangkok. Screens use stable `SC-01` through `SC-38` IDs; dialogs and alternative states use `ST-01` through `ST-41`. Desktop captures use a 1440 × 1000 viewport and mobile captures use 390 × 844, both at 2× pixel density. Pages are captured in full; modal screenshots use the viewport to preserve fixed overlay framing. Capture waits for finite UI animations before taking screenshots.

The 29 October 2026 refresh contains 135 captures: 38 desktop screens, 38 mobile screens, 41 desktop interaction/alternative states, 12 mobile interactions, and 6 dark-appearance screens. It includes the updated permission defaults/reasons, build-conflict notice, subscription timing and cancellation, relation correction and confirmation, archived workspace, bounded graph neighborhood, and inclusion before processing. Existing screen/state IDs and the seven workflow groups are retained; new states extend the appropriate groups.

The refreshed deliverables are in `artifacts/report-screenshots/2026-10-29/`, with distribution archive `artifacts/report-screenshots/scigraphrag-report-screenshots-2026-10-29.zip`. The 28 October package remains a historical snapshot.

Open `index.html` to browse and filter the gallery. `captions.csv` maps the figure IDs to report captions, routes, feature IDs, and PNG paths. `screen-overview.pdf` is a printable desktop thumbnail index. Insert the original PNG files into the report for full-resolution figures.

Optional arguments:

```powershell
node scripts/capture-report.mjs --origin=http://127.0.0.1:4173 --output=artifacts/report-screenshots/new-capture
node scripts/capture-report.mjs --date=2026-10-29 --only=ST-08,ST-29
```

Reusing a generated output folder updates the selected captures and regenerates its index. An unrelated manifest is rejected. The capture manifest records dimensions, SHA-256 hashes, capture timestamps, actual routes, workflow groups, browser errors, blocked external/API requests, and capture failures. A capture failure produces a nonzero exit status. `--date=YYYY-MM-DD` sets the output date and the date displayed in the gallery, PDF, and generated README.

The generated assets are intentionally excluded from Git and source formatting. Keep the screenshot package with the report deliverables. They document the UI preview, including its limitations; they do not establish working authentication, scientific processing, payment execution, or backend transitions.
