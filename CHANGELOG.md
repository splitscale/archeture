# Changelog

All notable changes to archeture. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.0] - 2026-12-04

### Added

- A side bar in place of the header: the name, the main menu and the Explorer. Each document in the Explorer unfolds to its sections, and several can be open at once.
- Drag the side bar's edge to resize it. Click the edge, or press `[`, to close or open the side bar.
- An agents card at the foot of the side bar: Claude Code and Codex, what is left of each plan, the agent for new chats, log in, log out and switch account, and the settings. While a chat runs, the card shows a working word.
- A cite remembers the code it points at. When that code changes, the block gets a warning, and Detach or Still true settles it.
- A sentence you edit after its last check gets a dotted underline. Check with agent quotes the edited sentences and checks them against the code first.
- Errors, Warnings and Hints open as cards from the counts in the footer.
- Drag a block or a line sideways to indent it one level. Indent and Outdent are also in the block menu.
- MCP: `remove_code_ref`, so that the agent can clear a stale cite.
- Notes are a draft that you commit or discard. Problems show as squiggles with a hover card, and in a Problems panel.

### Changed

- The header is gone. The theme, table and graph settings are in the agents card.
- Fix all is at the foot of the Errors and Warnings cards.
- The agent answers checks and questions in short, plain sentences, and its options name the action.
- Codex is listed as ready without a login check.

### Fixed

- Fix with agent could not clear a stale-cite warning: no tool removed the old cite.
- The text of a table row stays readable while its mark blinks.
- A code change warning no longer comes from line numbers that are out of date in the graph.
- The link toolbar no longer opens by itself when a block's text ends with a link.
- A table's column handle keeps the same gap from the cells as its row handle.
- A chat no longer hangs when archeture is rebuilt while it runs.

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

[Unreleased]: https://github.com/splitscale/archeture/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/splitscale/archeture/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/splitscale/archeture/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/splitscale/archeture/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/splitscale/archeture/releases/tag/v0.1.0
