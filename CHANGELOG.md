# Changelog

All notable changes to archeture. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- MCP: `remove_code_ref`, so that the agent can clear a stale cite.
- Notes are a draft that you commit or discard. Problems show as squiggles with a hover card, and in a Problems panel.

### Fixed

- Fix with agent could not clear a stale-cite warning: no tool removed the old cite.
- The text of a table row stays readable while its mark blinks.

## [0.3.0] - 2026-12-03

### Added

- Several documents in one project, also of the same kind. The document title in the header switches, adds, renames and copies them.
- Test Specification kind (ISO/IEC/IEEE 29119-3): test model, test cases, procedures and traceability.
- Project Charter kind for the first client meeting: problem, goals, options from the least code up, scope, deliverables with acceptance criteria, milestones and budget. Its scope, deliverables and milestones can go into the agreement as they are.
- Meeting notes on the fly in a Project Charter: click Notes or press Ctrl + Alt + J, and each note goes into the meeting notes with the time.
- Test cases: Markdown in preconditions, inputs and expected result, a Condition row that mentions the test model, and dropdowns for priority (No priority, Urgent, High, Medium, Low) and status (Todo, Passed, Failed, Blocked, or a value you add).
- `@` mentions of sections, table rows (for example COND-001), symbols and files. A code mention opens a code viewer with syntax colors.
- Fix all with agent, in the list of validate issues.
- The code graph rebuilds by itself 3 seconds after a code change while the app runs. Rebuild the graph now, in the settings menu, rebuilds it at once.
- MCP: `doc_graph` gives the documents as a compact graph, about a third of the size of the text, and `rebuild_graph` rebuilds the code graph. Without `--doc`, `archeture mcp` serves the read tools only, so your own agent can read the docs.
- Export notice with Open and Show in folder.

### Changed

- Tables wrap to fit by default.
- Spellcheck works only in the text that you are in.
- The block menu and the table row menu open on the left of their handles.
- `archeture index` leaves out files that git ignores.
- README: a shorter opening, and contributor material in CONTRIBUTING.md.

### Fixed

- The PDF export keeps checkboxes.
- HTML export: a link to another document is plain text instead of a dead link.
- The add-row button of a table appears only at its outer edge, and no longer covers the rows of a test case.
- A selected test case has one ring around the whole case.

## [0.2.0] - 2026-12-02

### Added

- One-line install scripts for Linux and Windows.
- Diagrams drawn on the page with Mermaid.js and ELK, with zoom, pan and full screen.
- Tables and code edit in place, with row and column handles.
- Agent account, plan usage, model and effort in the app.
- Print, and Wrap all tables to fit, in the settings menu.
- Keyboard shortcuts with undo.

### Changed

- archeture runs in the browser from a local server instead of a desktop window.

## [0.1.0] - 2026-12-01

- First release.

[0.3.0]: https://github.com/splitscale/archeture/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/splitscale/archeture/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/splitscale/archeture/releases/tag/v0.1.0
