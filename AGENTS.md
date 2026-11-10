# SciGraphRAG frontend working instructions

Read [the user-provided Harness task prompt](docs/harness-task-prompt.txt) at the start of each session and before implementing a Harness task. The user asked to retain and follow this workflow for this project. The text file preserves the original attachment verbatim.

## Workspace and scope

- The prompt's `D:\Capstone-Project\Root` is its original workspace path. Resolve the repositories from the actual checkout: this repository is `SciGraphRAG-FE`, with sibling repositories `../Harness` and `../SciGraphRAG-BE`.
- The user's assigned role is **FE-WEB**: frontend app shell, API client, mocks and UI. Keep implementation changes in this repository. Backend repositories are references unless the user explicitly authorizes an operation there.
- Read the current Harness instructions and concern owners required by the saved prompt before changing implementation. The saved template does not replace the current specifications.
- Preserve unrelated working-tree changes. Do not stash, reset, restore, discard, commit, push, merge or create a pull request without the user's explicit request.
- Keep credentials and `.env` values out of source, logs, fixtures and reports.

## Applying the task template

- `<TASK_ID>` and `<OWNER>` are placeholders for the actual assigned task. Saving this prompt does not assign a task or authorize starting unrelated work.
- For a Harness implementation task, follow the saved dependency checks, implementation classification, requirement tracing, verification gates and completion-report format.
- Do not invent unresolved business behavior, public contracts, architecture or data decisions. Continue independent work with sufficient evidence and report the affected blockers precisely.
- The user's saved prompt explicitly authorizes updating only the assigned task's status in `../Harness/TODO.md` after verification, following its DONE/PARTIAL/BLOCKED rules. This does not authorize changes to Harness requirements, dependencies, owners or other task entries. Respect filesystem permissions when performing any such update.
- Do not mark work complete or report checks as passing without evidence. Use the current Harness quality commands for the repositories actually changed.
