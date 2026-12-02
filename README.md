<div align="center">

<h1>archeture</h1>

<p>Write a Software Architecture Document with an AI agent.<br>
archeture indexes your code, and the agent writes the views, diagrams and decisions from it.<br>
Edit the document in the browser, comment on any line, and export it as PDF, Markdown or HTML.</p>

[![Release](https://img.shields.io/github/v/release/splitscale/archeture)](https://github.com/splitscale/archeture/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/splitscale/archeture/release.yml?label=build)](https://github.com/splitscale/archeture/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Rust](https://img.shields.io/badge/rust-1.95%2B-orange)](https://www.rust-lang.org)
![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows-lightgrey)
[![Agent](https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex-8A63D2)](#agent)

<p><a href="#install">Install</a> · <a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#commands">Commands</a> · <a href="CONTRIBUTING.md">Contributing</a> · <a href="#license">License</a></p>

<img alt="archeture: the 4.2 Composition view written by the agent, a comment on a block, and the agent chat with its reply" src="docs/screenshot.png" width="900">

</div>

archeture writes a Software Architecture Document (SAD) with an AI agent. It indexes your code into a graph. The agent reads the graph through archeture's tools, writes the sections, and draws and checks the diagrams. You read and edit the result in a local web app.

The SAD follows ISO/IEC/IEEE 42010. The views follow the IEEE 1016 viewpoints, and the threat model uses STRIDE per element.

archeture is one binary with a local web server, an MCP server, the code index (graphify-rs), a diagram renderer (merman) and a PDF engine (Typst). The only other program it needs is an agent CLI: Claude Code or Codex.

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

2. Create the document. This indexes the code and creates `.archeture/` with an empty document outline:

   ```sh
   cd path/to/your/project
   archeture init
   ```

3. Open the app:

   ```sh
   archeture
   ```

   The browser opens the document. If you run `archeture` without `init`, the start screen opens. Click **Choose folder…** there to create the document.

4. Click **Write with agent** in the header. The agent reads the code graph and writes the empty sections. You can see its steps in the chat window.
5. Read the document. To change a block, edit it in place, or select it and click **Ask agent**.
6. To export, open the settings menu (gear icon) and select **PDF**, **Markdown**, **HTML** or **Print…**.

To use Codex instead of Claude Code, see [Agent](#agent).

## Features

- The document has an outline with the status of each section (empty, draft or stale). Text blocks edit in place with a formatting toolbar and a `/` menu, and changes save as you type.
- Tables have row and column handles to sort, move, insert and delete. A wide table overflows to the right, or you can wrap it to fit.
- Diagrams are Mermaid. Each one has a toolbar to edit the source, ask the agent to update or explain it, or view it full screen with pan and zoom.
- Select text or a block to ask the agent about it, comment on it, highlight it or turn it into another block type. Comment threads stay level with the line they quote, and the agent can answer them.
- The agent chat shows each step in words and the reply as it is written. You can mention project files with `@`, queue the next message while the agent works, and reopen old chats from the history.
- The **Agent** menu in the header shows the account and the plan usage, and logs you in or out. The message box picks the model and effort, and a ring shows how much of the context the chat uses, with **Compact** and **Clear** in its menu.
- The code graph stays up to date. While the app runs, a worker watches the project's code files and rebuilds the graph 3 seconds after the last change. It skips files that git ignores, hidden folders such as `.archeture/` and build folders such as `target/` and `node_modules/`. The page updates by itself. To turn the worker off, clear **Rebuild the graph when code changes** in the settings menu. The agent can also rebuild the graph with the `rebuild_graph` tool.
- The graph build reads the syntax tree of each file (graphify-rs). It uses no AI model, so a rebuild costs no tokens.
- Export from the settings menu as PDF, Markdown or HTML, or print. Press Ctrl + / for the keyboard shortcuts.

## Agent

Set the agent CLI in `.archeture/config.toml`:

```toml
agent = "claude"   # or "codex"
watch_code = false # optional: do not rebuild the graph when the code changes
```

archeture starts the agent itself, one process for each chat run, connected to `archeture mcp`. Claude Code runs with its built-in tools off, so it learns about the code only from the graph tools. The agent follows a writing guide based on Simplified Technical English and a diagram guide based on five rules for UML diagrams.

## Where the document lives

`.archeture/` in your project holds the document: `doc.json` for the sections and one Markdown file for each block in `blocks/`. Commit it with your code. Comments, chat transcripts and the recent-projects list stay on your computer, in the app data folder, and never go in the repository.

## Commands

| Command | What it does |
| --- | --- |
| `archeture init` | Indexes the repo and creates `.archeture/` with the SAD outline. Fills metadata from `Cargo.toml`, `package.json` or the git remote. |
| `archeture index` | Rebuilds the code graph. The app does this by itself when the code changes. |
| `archeture` or `archeture open [--port N] [--no-browser]` | Starts the app on `127.0.0.1` and opens it in the browser. If the folder has no document, the page shows the start screen. The default port is a free one. |
| `archeture mcp` | MCP server on stdio for an agent CLI. |
| `archeture ask "<message>" [--block <id>]` | One headless agent run without the app. |
| `archeture validate` | Finds views without a viewpoint, stale cites, empty required sections, diagrams that do not render and diagrams without a discussion. Exits with code 1 when it finds issues. |
| `archeture export --md \| --html \| --pdf [-o FILE]` | Writes the document. Markdown goes to standard output by default. HTML and PDF go to `.archeture/export/` by default. |

Use `-C DIR` with any command to run it in another folder.

## Known limits

- graphify-rs does not emit inheritance edges. The class diagram reads the declaration line of each class to find its base types. This works for Java, Kotlin, C#, TypeScript and Python. It does not find Rust `impl Trait for Type` blocks.
- The class diagram shows methods only. The graph has no fields.
- The DFD and STRIDE tables sort components by folder name (for example `persistence` becomes a data store). The agent or the user corrects the result.
- Traceability matches the §2 concerns to sections and components by keywords.
- `archeture index` rebuilds the full graph each time.
- The Codex adapter follows the `codex exec --json` event format. It has no test against a real Codex install.

## Contributing

To build archeture, run it in dev mode, or change the app, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The app is built with [BlockNote](https://www.blocknotejs.org) (MPL-2.0), [Mermaid.js](https://mermaid.js.org) (MIT) and [shadcn/ui](https://ui.shadcn.com) (MIT), with icons from [Lucide](https://lucide.dev) (ISC). The term definitions come from [SEVOCAB](https://pascal.computer.org). Copyright © 2026, IEEE. Used by permission. Copyright © 2026, ISO/IEC.

## License

archeture is licensed under the MIT License. See [LICENSE](LICENSE).
