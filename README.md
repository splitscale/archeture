<div align="center">

<h1>Archeture</h1>

<h1>The only true living documentation<h1>

[![Release](https://img.shields.io/github/v/release/splitscale/archeture)](https://github.com/splitscale/archeture/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/splitscale/archeture/release.yml?label=build)](https://github.com/splitscale/archeture/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Rust](https://img.shields.io/badge/rust-1.95%2B-orange)](https://www.rust-lang.org)
![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows-lightgrey)
[![Agent](https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex-8A63D2)](#agent)

<p><a href="#install">Install</a> · <a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#commands">Commands</a> · <a href="CONTRIBUTING.md">Contributing</a> · <a href="#license">License</a></p>

<img alt="archeture: the Software Architecture Document open at 4.7 Interaction view, a sequence diagram of one chat run with its discussion below. The side bar lists the project's documents in life-cycle order, the open one unfolded to its sections with 4.7 marked, and the agents card for Claude Code and Codex at its foot." src="docs/cover.png" width="900">

</div>

archeture indexes your code from its syntax tree, so the same code always gives the same graph. An AI agent writes the Software Architecture Document and the Test Specification from that graph, to ISO/IEC/IEEE 42010 and 29119-3. A Project Charter turns the notes of a first client meeting into what you will build, with sections you can paste into the agreement. When the code changes, validate shows which blocks no longer match. More kinds are planned: see [docs/kinds](docs/kinds/README.md).

Each block is one Markdown file in `.archeture/`, so the docs change in the same pull request as the code. archeture replaces CodeSee and tools like it. It is one Rust binary and needs only an agent CLI: Claude Code on the $20 Pro plan, or Codex. Local models are planned.

## Install

Linux (x86_64). The script puts `archeture` in `~/.local/bin`:

```sh
curl -fsSL https://raw.githubusercontent.com/splitscale/archeture/main/install.sh | sh
```

Windows (PowerShell). The script puts `archeture.exe` in `%LOCALAPPDATA%\Programs\archeture` and adds that folder to your `PATH`:

```powershell
irm https://raw.githubusercontent.com/splitscale/archeture/main/install.ps1 | iex
```

Both scripts install the latest release. To install a different release, set `ARCHETURE_VERSION` (for example `0.2.0`). To use a different folder, set `ARCHETURE_DIR`.

You can also download the archive yourself. Each release has an archive for Linux (`archeture-<version>-linux-x86_64.tar.gz`) and Windows (`archeture-<version>-windows-x86_64.zip`). Unpack the archive and put `archeture` on your `PATH`.

The agent chat needs the Claude Code CLI (`claude`) or the Codex CLI (`codex`), installed and logged in.

To build from source, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Quick start

1. Install archeture (see [Install](#install)), and install and log in to Claude Code:

   ```sh
   claude auth login
   ```

2. Create the first document. This indexes the code and creates `.archeture/` with an empty SAD. For a Test Specification, add `--kind test-spec`:

   ```sh
   cd path/to/your/project
   archeture init
   ```

3. Open the app:

   ```sh
   archeture
   ```

   The browser opens the document. If you run `archeture` without `init`, the start screen opens. Click **Open folder**, then **New document**. To add more documents later, click the icon beside the project name in Explorer.

4. Click **Write with agent** in the header. The agent reads the code graph and writes the empty sections. You can see its steps in the chat window.
5. Read the document. To change a block, edit it in place, or select it and click **Ask agent**.
6. To export, open the settings menu (gear icon) and select **PDF**, **Markdown**, **HTML** or **Print…**.

To use Codex instead of Claude Code, see [Agent](#agent).

## Features

- The document title in the header lists the documents of the project. You can switch, add, rename and duplicate them there. Click **archeture** to see all of them and the recent ones.
- Problems that `archeture validate` finds show as in VS Code. A wavy line marks the exact text: red for an error, amber for a warning. In a test case it marks the field value. For an empty required section it marks the section heading. Point at the line, or put the caret in it and press Ctrl + ., to see the problem with **Fix with agent**, **Fix manually** and **Ignore**.
- The footer counts errors, warnings and hints. Click a count to open its card, or press Ctrl + Shift + M for the first one that has any. A card groups its issues by section. Click an issue to go to it. From there, fix all the errors or warnings with the agent, or restore the ones you ignored.
- A block can link to the code it makes a claim about (the agent links it with `add_code_ref`). archeture keeps a fingerprint of that code: its text without comments, blank lines and indentation. A move or a reformat keeps the fingerprint. When what the code does changes, or the code is renamed or deleted, the claim gets a warning: "The code changed: `write()` in `src/doc.rs` is different from when this text was checked." In the hover card, **Still true** keeps the text and records the code as it is now, and **Detach** removes the link, for text that explains or states a business rule and is not about that code. Text without a link is never checked. When you change the text of a linked block, it gets a hint instead: a dotted blue line under the edited sentences, which appears only after you stop typing and leave the block. **Check with agent** compares the text with the code and asks before it changes anything. The footer counts hints apart from problems, and a hint never fails `archeture validate`. Changes to case, spacing and punctuation do not count.
- When only you can decide something, the agent asks in the chat with choices.
- The side bar has a menu of commands, and two tabs: **Explorer** (the project and its documents) and **Contents** (the table of contents, with sections that fold). File, Close document goes to the start screen; File, Open recent lists the documents you opened. Click the open tab to close its panel. Drag the right edge to resize it, and double-click the edge to reset it. The icons beside the project name add, rename and duplicate documents.
- The table of contents shows the status of each section (empty, draft or stale). Text blocks edit in place with a formatting toolbar and a `/` menu, and changes save as you type.
- Tables have row and column handles to sort, move, insert and delete. A wide table wraps to fit, or you can let it overflow to the right.
- Diagrams are Mermaid. Each one has a toolbar to edit the source, ask the agent to update or explain it, or view it full screen with pan and zoom.
- In a Project Charter, click **Notes** at the bottom right of the document, click **Take notes** in the Meeting notes heading, or press Ctrl + Alt + J. Type a note and press Enter. The note waits in a list with its time, and you can remove it. Click **Commit**, or press Ctrl + Enter, to add all the notes to the meeting notes in one step. Ctrl + Z undoes it. **Discard** drops the notes. Notes that you did not commit stay when you close the notes or reload the page, and the **Notes** button shows how many there are. The agent drafts the charter from the meeting notes.
- The priority and the status of a test case are dropdowns. Type in the status list to add a value of your own.
- Type `@` to mention a section, a symbol or a file. A section mention opens the section, and a code mention shows the code at that place.
- Select text or a block to ask the agent about it, comment on it, highlight it or turn it into another block type. Comment threads stay level with the line they quote, and the agent can answer them.
- The agent chat shows each step in words and the reply as it is written. You can mention project files with `@`, queue the next message while the agent works, and reopen old chats from the history.
- The **Agent** menu in the header shows the account and the plan usage, and logs you in or out. The message box picks the model and effort, and a ring shows how much of the context the chat uses, with **Compact** and **Clear** in its menu.
- The code graph stays up to date. While the app runs, a worker watches the project's code files and rebuilds the graph 3 seconds after the last change. It skips files that git ignores, hidden folders such as `.archeture/` and build folders such as `target/` and `node_modules/`. The page updates by itself. To turn the worker off, clear **Rebuild the graph when code changes** in the settings menu. **Rebuild the graph now**, in the same menu, rebuilds it at once. The agent can also rebuild the graph with the `rebuild_graph` tool.
- The graph build reads the syntax tree of each file (graphify-rs). It uses no AI model, so a rebuild costs no tokens.
- Export from the settings menu as PDF, Markdown or HTML, or print. Press Ctrl + / for the keyboard shortcuts.

## Agent

Set the agent CLI in `.archeture/config.toml`:

```toml
agent = "claude"   # or "codex"
watch_code = false # optional: do not rebuild the graph when the code changes
```

Your own agent can read the docs too, for example Claude Code while it works on the code: `claude mcp add archeture -- archeture -C /path/to/project mcp`. Its `doc_graph` tool gives all documents as a compact graph, with one line for each section, block, requirement, condition and test case, and the links between them and to the code. That is about a third of the size of the text, and a query such as `conflict save` returns only the matching part. The agent then reads only the blocks it needs. The tool's description names the SAD, SRS, BRD, SDD, test specification, requirements, architecture and ADRs, so an agent uses it when you ask about the docs. Without `--doc`, the server only reads.

archeture starts the agent itself, one process for each chat run, connected to `archeture mcp`. Claude Code runs with its built-in tools off, so it learns about the code only from the graph tools. The agent follows a writing guide based on Simplified Technical English and a diagram guide based on five rules for UML diagrams.

## Where the document lives

`.archeture/docs/` in your project has one folder for each document: `doc.json` for the sections and one Markdown file for each block in `blocks/`. The folder keeps its name when you rename the document. The first run on a project of v0.2 moves its document to `.archeture/docs/sad/`. Commit it with your code. Comments, chat transcripts and the recent-projects list stay on your computer, in the app data folder, and never go in the repository.

## Commands

| Command                                                   | What it does                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archeture init [--kind K] [--title T]`                   | Indexes the repo and creates `.archeture/` with one document (`sad` by default, or `test-spec`). Fills metadata from `Cargo.toml`, `package.json` or the git remote.                                                                                                                                        |
| `archeture new <kind> [--title T] [--link ID]`            | Adds a document. `--link` names a document that it can cite.                                                                                                                                                                                                                                                |
| `archeture list`                                          | Lists the documents: ID, kind and title.                                                                                                                                                                                                                                                                    |
| `archeture index`                                         | Rebuilds the code graph. The app does this by itself when the code changes.                                                                                                                                                                                                                                 |
| `archeture` or `archeture open [--port N] [--no-browser]` | Starts the app on `127.0.0.1` and opens it in the browser. If the folder has no document, the page shows the start screen. The default port is a free one.                                                                                                                                                  |
| `archeture mcp`                                           | MCP server on stdio for an agent CLI. Without `--doc` in a project with several documents, it only reads.                                                                                                                                                                                                   |
| `archeture ask "<message>" [--block <id>]`                | One headless agent run without the app.                                                                                                                                                                                                                                                                     |
| `archeture validate`                                      | Finds text whose linked code changed or is gone, empty required sections, diagrams that do not render or have no discussion, views without a viewpoint, and test cases without an expected result or a trace. Checks every document, or the one that `--doc` names. Exits with code 1 when it finds issues. |
| `archeture export --md \| --html \| --pdf [-o FILE]`      | Writes the document. Markdown goes to standard output by default. HTML and PDF go to `.archeture/export/` by default.                                                                                                                                                                                       |

Use `-C DIR` with any command to run it in another folder. Use `--doc ID` to name the document when the project has more than one.

## Known limits

- graphify-rs does not emit inheritance edges. The class diagram reads the declaration line of each class to find its base types. This works for Java, Kotlin, C#, TypeScript and Python. It does not find Rust `impl Trait for Type` blocks.
- The class diagram shows methods only. The graph has no fields.
- The DFD and STRIDE tables sort components by folder name (for example `persistence` becomes a data store). The agent or the user corrects the result.
- The list of tests finds them by path, name and attribute. A function counts as tested only when a test calls it directly.
- Traceability matches the §2 concerns to sections and components by keywords.
- `archeture index` rebuilds the full graph each time.
- The Codex adapter follows the `codex exec --json` event format. It has no test against a real Codex install.

## Contributing

To build archeture, run it in dev mode, or change the app, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The app is built with [BlockNote](https://www.blocknotejs.org) (MPL-2.0), [Mermaid.js](https://mermaid.js.org) (MIT) and [shadcn/ui](https://ui.shadcn.com) (MIT), with icons from [Lucide](https://lucide.dev) (ISC). The term definitions come from [SEVOCAB](https://pascal.computer.org). Copyright © 2026, IEEE. Used by permission. Copyright © 2026, ISO/IEC.

## License

archeture is licensed under the MIT License. See [LICENSE](LICENSE).
