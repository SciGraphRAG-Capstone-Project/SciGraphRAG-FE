# Report screenshots

The prior `SC-*` captures show the retired prototype and must not describe the current frontend. Version 2 uses `FE-*` identifiers in [the inventory](../scripts/report-screens.mjs), with 29 screen/modal states grouped by user goal.

Start the mock server, then capture in a second terminal:

```powershell
npm.cmd run dev:mock -- --host 127.0.0.1 --port 4173 --strictPort
node scripts/capture-report.mjs --date=2026-11-08
```

Output goes to `artifacts/report-screenshots/harness-2026-11-08/`: desktop/mobile PNGs, three selected dark variants, an HTML gallery and a JSON manifest with hashes, actual image dimensions, routes, roles, failures, browser exceptions and overflow findings. `--only=FE-13,FE-19` supports a small inspection run; use another `--output=artifacts/...` directory for partial runs because each manifest describes that run only.

Each browser context starts with the intended theme preference. Captures wait for dialogs, fonts and layout to settle. Modal states use the viewport so their controls remain visible; other states use full-page images. The generator rejects images wider than the requested viewport. The 8 November set contains the research-workspace redesign; earlier dated galleries remain historical.

Captures sign in with synthetic contract fixtures and navigate within the same session. They show UI states, not real backend acceptance. Google, external providers, production PDF rights and pending Harness decisions cannot be approved from screenshots. Generated output remains ignored by Git.
