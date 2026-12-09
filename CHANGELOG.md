# Changelog

All notable changes to archeture. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.9.0] - 2026-12-10

### Added

- Semantic links in the doc graph, from a small local model (Model2Vec potion-base-8M, about 30 MB, CPU only, no API cost). doc_graph joins blocks that say related things with a related edge, and a query also finds blocks that mean it in other words. The model is downloaded once, the first time the doc graph is built. After an edit only the changed block is encoded again. `ARCHETURE_SEMANTIC=0` turns it off; without the model the doc graph is as before.

## [0.8.0] - 2026-12-09

### Added

- Your own kinds of document. File › Save as template makes one from a document's outline, with its text as starter text if you want. New document › Custom document starts one from scratch. File › Document kinds edits a kind: name, tag, sections, block types, who fills each section, and the agent's instructions. A kind in use cannot be deleted; editing a kind does not change existing documents.
- Icon and color. Click a document's icon, in the Explorer or its header, to pick one of 45 icons and 9 colors for that document. Document kinds sets them for a whole kind, built-in ones too.
- The agent can search the web and read pages (Claude Code: WebSearch and WebFetch; Codex: live search), for public facts such as standards, laws and vendors. It names each source as a link. Agent › Let the agent search the web, or `web = false` in config.toml, turns it off for the project.

### Fixed

- Rebuild the graph now updates the code search at once. Since 0.7.0 it read graph.json from the old folder.

## [0.7.1] - 2026-12-09

### Added

- `archeture migrate` moves a project of v0.6 or before to the layout of v0.7 and says what it moved. Any other command still does the move on its own.

### Fixed

- Search, validate and the agent's code lookups no longer crash when the code graph is older than the code and a file got shorter since.

## [0.7.0] - 2026-12-09

### Changed

- Documents live in one SQLite file, `.archeture/docs.db`, that you commit with your code. Each row keeps the text that the document and block files held.
- The code graph (graph.json) is no longer in the repo. It stays in the project's local data folder, so a rebuild no longer changes thousands of lines in a commit.

### Migration

- The first open of a project of v0.6 or before moves `.archeture/docs/` into docs.db in one transaction, and removes the files only after the commit. It moves `.archeture/graph/graph.json` to the local data folder. Commit the result once.

## [0.6.0] - 2026-12-08

### Added

- Search (Ctrl K, or Search at the top of the side bar): documents and code that match the words, as you type. Documents show the section and the text around the match; code shows the name, file:line and the matching line. Enter opens the result, Tab switches between Documents and Code, and Ctrl Enter asks the agent.
- Code store: the code graph and a full-text index of the code and the documents, in one SQLite file in the project's local data folder, not in the repo. Each update is one transaction, and only changed files are indexed again. The code watcher, Rebuild graph and `archeture index` keep it current.

### Changed

- query_graph ranks with BM25 over each symbol's name, path and code, so plain words find code whose name does not contain them ("saving" finds save, "save doc" finds saveDoc).
- The agent's MCP server answers query_graph, get_node and code links from the store, without loading the whole graph. Diagrams and tables still load it.

## [0.5.2] - 2026-12-08

### Changed

- Documents never name a file or folder path. The agent names modules, components, classes and features, and does not describe the folder structure. A style note flags a path in the text.
- Chat replies, comment replies and questions name the section or the feature, or quote the text, never a raw ID.
- Code links show the class or function name. The link still opens the code.
- Component and data-flow diagrams and the module table group the code by its dependencies, not by its folders.

### Added

- The interfaces table reads public interfaces and traits from the source, with their operations and the types that implement them.
- The install scripts send one anonymous install event. DO_NOT_TRACK=1 or ARCHETURE_NO_TELEMETRY=1 turns it off.

### Fixed

- The data-flow diagram no longer gets a style note for its own trust boundary.

## [0.5.1] - 2026-12-05

### Changed

- New logo: the metaball mark in the side bar, the docs and the favicon.
- The chat says "outdated" instead of "stale" for text whose code changed.

## [0.5.0] - 2026-12-05

### Added

- Business Requirements Document (BRD), the BRS of ISO/IEC/IEEE 29148 under its common name. Its outline follows 29148 §9.3, with the stakeholder needs and transition requirements of the BABOK Guide. Write with agent drafts it from the project charter, and validate checks the scope, the goals and each business requirement.
- Stakeholder Requirements Document (StRD), the StRS of ISO/IEC/IEEE 29148 §9.4: stakeholders, user requirements, operational scenarios and life-cycle concepts. The stakeholder list is yours: the agent does not ask how many there are, and validate does not count them.
- Software Requirements Specification (ISO/IEC/IEEE 29148 §9.6), Software Design Document (IEEE 1016, all twelve design viewpoints) and Interface Specification can now be created. The SRS checks that each requirement says shall and has a priority and a verification method; the Interface Specification checks that each interface in its inventory has a section.
- Linked code as chips: each code link of a block shows its name and file:line under the line of text that names it, or under the block. A hover shows the code at that line with syntax colors, and a click opens it. A file or folder written as inline code gets a chip too. Settings, Documents, turns the chips off.
- Document guide (Help, Document guide): each kind of document in plain words, in the order of the life cycle: what it is, when it is the right choice and when to skip it, who writes and reads it, the steps, and when it is done.
- Explain on each error, warning and hint: the agent says what is wrong, why archeture shows it and how to fix it, and changes nothing. A problem's icon in the Problems card opens it with Fix with agent, Explain and Go to problem.
- Meeting notes have a type: note, question, risk, out of scope or budget, picked with Ctrl+Left and Ctrl+Right. Ctrl+Up and Ctrl+Down edit the pending notes in place. After a commit, the page goes to Meeting notes and the block lights up.
- While the agent writes a block, the block shows that it is about to change; a block it adds shows as a skeleton.
- The document title is edited in place, at the top of the page.

### Changed

- Document kinds and documents are listed in the order of the software life cycle: charter, BRD, StRD, SRS, SAD, Software Design Document, Interface Specification, Test Specification.
- The New document dialog is a list of the kinds with what each is and when it fits. The new document takes the kind's name; rename it from its title.
- Errors, warnings and hints are in one Problems card, opened from one counts button in the footer.
- The meeting notes bar opens from Take notes, under the document, as wide as the text.
- The agent writes chat replies in Simplified Technical English: the answer first, then short parts with headings only when needed. It links the code that a statement is about; the text describes the code and needs no line for each link.
- Table handles are BlockNote's own, centered on the table's border; their menu opens on the left. Rows and columns are inserted and removed with BlockNote's table commands, and the header row has the secondary fill.
- Dialogs, cards and menus use shadcn components and the app's panel style.

### Fixed

- The agents card lists every agent at start, and looks again when the window comes back.
- The agent badge shows the agent's own error, and names the agent and the limit that is nearly used.
- The side bar's foot stays at the bottom of the window, and the Explorer's title row stays at the top while its list scrolls.
- The Explorer highlights one row at a time.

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

[Unreleased]: https://github.com/splitscale/archeture/compare/v0.5.2...HEAD
[0.5.2]: https://github.com/splitscale/archeture/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/splitscale/archeture/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/splitscale/archeture/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/splitscale/archeture/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/splitscale/archeture/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/splitscale/archeture/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/splitscale/archeture/releases/tag/v0.1.0
