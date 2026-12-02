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

<p><a href="#install">Install</a> · <a href="#quick-start">Quick start</a> · <a href="#the-app">The app</a> · <a href="#commands">Commands</a> · <a href="#mcp-tools">MCP tools</a> · <a href="#license">License</a></p>

<img alt="archeture: the 4.2 Composition view written by the agent, a comment on a block, and the agent chat with its reply" src="docs/screenshot.png" width="900">

</div>

archeture writes a Software Architecture Document (SAD) with an AI agent. The tools index the code, query the graph, and generate and validate diagrams. The agent decides what to write.

The SAD follows ISO/IEC/IEEE 42010. The views follow the IEEE 1016 viewpoints. The threat model uses STRIDE per element.

archeture is one binary. It contains a local web server for the app, the MCP server, the code index (graphify-rs), the diagram renderer (merman) and the PDF engine (Typst). The only outside program is the agent CLI: Claude Code or Codex.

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

To install from source, run `make install`, or `make ui` and then `cargo install --path .`.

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

To use Codex instead of Claude Code, set `agent = "codex"` in `.archeture/config.toml`. See [Agent](#agent).

## Build

To build, you need Rust 1.95 or later and Node.js 20 or later.

```sh
make build
```

`make build` runs `npm ci` and `npm run build` in `web/`, which writes the app into `ui/`. Then it runs `cargo build --release`, which embeds `ui/` in the binary. If `ui/` is missing, a plain `cargo build` embeds a page that tells you to run `make ui`.

## Use

1. Run `archeture` in a project folder. archeture starts a server on `127.0.0.1`, prints its address and opens it in your browser. Press Ctrl+C in the terminal to stop it.
2. If the page shows the start screen, click a project under **Open recent project**, or click **Choose folder…** and select the project folder in the folder dialog. If the folder has no document, archeture indexes the code and creates `.archeture/`. You can also skip the start screen: run `archeture -C <folder>`.

3. Select a block or some text, then click **Ask agent**. You can also click **+ New chat** in the bar at the bottom right.
4. To check the document, run `archeture validate`. The agent also checks it with its validate tool.
5. To export, open the settings menu (gear icon) and select a format, or run `archeture export --pdf`.

## The app

| Area | What it does |
| --- | --- |
| Header | Project name and path, agent CLI, number of running chats, **Write with agent** (opens a chat with a request to write the empty and stale sections, which you can change before you send it), and the settings menu (gear icon): theme (light, dark or same as system), **Open folder…** to change project, and export as PDF, Markdown or HTML. |
| Outline | Sections with status (empty, draft, stale). Click a section to go to it. The section at the top of the page is bold, and the address ends with its link (`#sec-…`), so you can copy or bookmark it. |
| Rich blocks | Prose, ADR, rows, cards, table, matrix, definition-list and key-value blocks are always editable in BlockNote: formatting toolbar, slash menu (`/`), and a drag handle for the paragraphs inside the block. The handle menu has **Block actions…**, which opens the block menu. Changes save about a second after you stop typing. |
| Table handles | Point to a rich table to see its row and column handles. Drag one to move the row or column, or click it for its menu: sort, copy, insert, move, format, wrap to fit and delete. A wide table overflows the document to the right, and scrolls when it reaches the edge of the window. **Wrap the table to fit** (also **Table width** in the block menu) keeps it in the document's width, in this browser. The settings menu has **Wrap all tables to fit** for the whole document. The menu outlines the row or column it acts on. |
| Code blocks | Always editable in place. Tab indents. Changes save about a second after you stop typing. |
| Source blocks | Diagram and sequence blocks have a code icon (**Edit source**) that opens the Mermaid source. A click on the block does not open it. Click outside the source to save. Press Escape to cancel. |
| Block handles | Point to a block to see **+** (insert a block below) and **⋮⋮** (select, drag, or open the block menu). |
| Diagrams | A diagram fits the column. Point to it to show its toolbar: **Edit source**, **Update with agent** and **Explain with agent** (each opens a chat with a request that you can change before you send it), and **Full screen**. In full screen, drag to pan, and zoom with Ctrl + wheel or the toolbar. Press Esc to exit. |
| Keyboard | Press Ctrl + / for the list of shortcuts. Typing has undo in each editor. Outside an editor, Ctrl + Z undoes block actions: insert, delete, duplicate, move, turn into, highlight and regenerate. Esc selects the block that you edit. |
| Text selection | Ask agent, Comment, Highlight, Rewrite, Turn into. |
| Block menu | Ask agent, Comment, Highlight, Turn into, Regenerate from graph, Copy block link, Duplicate, Delete. |
| Comments | The text that a thread quotes is highlighted, and the thread stays level with that row. A thread without a quote stays level with its block. Point to a thread to mark its text more strongly. Use ✓ to resolve. Use the sparkles icon, the same one as **Ask agent** in the toolbar, to ask the agent to answer. |
| Agent chat | A floating window. The reply shows as it is written, and the agent's steps show in words. Block names in a reply are links. You can write the next message while the agent works: it waits. Each chat keeps its unsent text. Press ↑ in an empty box for your last message, and Esc to minimize. Chips show the selection and the position that go with the next message; click × on a chip to leave it out. A click or a selection inside a block puts only that content in context; select the block from its handle or menu to put the whole block in context. Type `@` to mention a project file: the list starts at the project root, a folder opens its contents, and other text searches all paths. The agent reads mentioned files with `read_file`. |
| Agent settings | Click the **Agent** pill in the header to see the account that is logged in, the plan usage (Claude Code only), and to log in or log out. The message box has one picker for the model and the effort of the next run (for example "Opus 5.5 High"), kept in this browser. "Default" names the model the agent used last. The ring next to the send button shows how much of the context the chat uses. Its menu compacts the conversation (Claude Code only) or clears the context, so the next message starts a new session. |
| Footer | At the left: the line and column of the caret. In a rich block, the line is the paragraph or list item. At the right: one tab for each open chat (bold: a new reply), and the chat history. Minimize keeps the run going. × stops the run and closes the chat; reopen it from the history. |

If the agent changes a block while you edit it, your text stays in the editor. archeture does not replace the agent's change until you save again.

## Commands

| Command | What it does |
| --- | --- |
| `archeture init` | Indexes the repo and creates `.archeture/` with the SAD outline. Fills metadata from `Cargo.toml`, `package.json` or the git remote. |
| `archeture index` | Rebuilds the code graph. |
| `archeture` or `archeture open [--port N] [--no-browser]` | Starts the app on `127.0.0.1` and opens it in the browser. If the folder has no document, the page shows the start screen. The default port is a free one. |
| `archeture mcp` | MCP server on stdio for an agent CLI. |
| `archeture ask "<message>" [--block <id>]` | One headless agent run without the app. |
| `archeture validate` | Finds views without a viewpoint, stale cites, empty required sections, diagrams that do not render and diagrams without a discussion. Exits with code 1 when it finds issues. |
| `archeture export --md \| --html \| --pdf [-o FILE]` | Writes the document. Markdown goes to standard output by default. HTML and PDF go to `.archeture/export/` by default. |

Use `-C DIR` with any command to run it in another folder.

## Make tasks

Run `make` to list the tasks.

| Task | What it does |
| --- | --- |
| `make build` | Builds the release binary. |
| `make dev DIR=<project>` | Dev mode. Edits in `web/` reload the page in place. |
| `make run DIR=<project>` | Runs a debug build and opens it in the browser. |
| `make test` | Runs the tests. |
| `make lint` | Runs clippy and checks formatting. |
| `make fmt` | Formats the code. |
| `make install` | Builds, then links the binary to `~/.local/bin/archeture`. |
| `make uninstall` | Removes that link. |
| `make release V=0.1.1` | Sets the version, commits, tags `v0.1.1` and pushes. CI then builds the archives and publishes the release. |
| `make clean` | Removes the build output. |

## The app code

`web/` is the whole app: one React app in TypeScript (`src/App.tsx`, `Doc.tsx`, `Comments.tsx`, `Chat.tsx`, `RichEditor.tsx`, the store in `state.ts`, and the backend data types in `types.ts`), styled with [Tailwind CSS](https://tailwindcss.com) v4, with [BlockNote](https://www.blocknotejs.org) (MPL-2.0) and its Mantine UI. It runs on Preact: Vite's Preact preset maps `react` and `react-dom` to `preact/compat`, so the code is written as React. `npm run build` type-checks with `tsc`, then Vite builds it into `ui/`, which the binary embeds. `npm run typecheck` runs only the type check.

Rich blocks (prose, ADR, rows, cards, table, matrix, definition list, key-value) use BlockNote:

- The block's file stays Markdown. BlockNote's Markdown conversion is lossy: highlights (`==text==`), colors, underline and alignment (also of table columns) have no Markdown form that it keeps, so the toolbar and slash menu leave them out.
- After you edit a rich block, BlockNote rewrites its Markdown in its own style, for example `*` for list items and padded table cells.
- A definition list is stored as `Term`, then `: definition`. In the editor, a definition is indented under its term: press Tab to indent a line.
- If the agent changes a block while you type in it, a bar asks whether to keep your text or use the new text.

Diagrams on the page are drawn with [Mermaid.js](https://mermaid.js.org) (MIT) and the ELK layout (`src/mermaid.ts`), loaded on demand, flat, with Mermaid's neutral or dark theme. merman still checks the source and draws the exports. The page shows merman's SVG while Mermaid.js loads and when Mermaid.js cannot draw a source.

Menus, the shortcuts dialog, tooltips, buttons and key hints are [shadcn/ui](https://ui.shadcn.com) components on Base UI (`src/components/ui/`, `components.json`). `src/index.css` maps shadcn's color names to the app's tokens. `src/shortcuts.ts` is the one list of shortcuts.

## Language and diagram guide

The agent follows `src/guide/writing.md` (Simplified Technical English, and the verbal forms of the IEEE SA Standards Style Manual) and `src/guide/diagrams.md` (after Geert Bellekens' five rules for UML diagrams). Its write tools return style notes, for example for a sentence of more than 25 words or a diagram of more than 15 elements. `src/guide/terms.tsv` has definitions from [SEVOCAB](https://pascal.computer.org), each with its source. Copyright © 2026, IEEE. Used by permission. Copyright © 2026, ISO/IEC.

## Dev mode

`make dev DIR=../accounting` starts two servers on that project:

- archeture on port 7330.
- Vite on port 5173, with hot reload. Vite forwards `/api` to archeture.

archeture opens the Vite address in the browser. When you save a file in `web/`, the page updates in place. When you change Rust code, press Ctrl+C and run `make dev` again.

## The server

The page talks to archeture over HTTP: `POST /api/<command>` runs a command, and `GET /api/events` is a stream of server-sent events (file and chat changes). The server listens on `127.0.0.1` only. The address that archeture prints contains a random access token, and each `/api` request must send it. A request whose `Host` header is not `127.0.0.1` or `localhost` gets a 403 error. Other web pages in the same browser therefore cannot use the server.

## Agent

Set the agent CLI in `.archeture/config.toml`:

```toml
agent = "claude"   # or "codex"
```

archeture starts the agent itself, one process for each chat run, connected to `archeture mcp`. Claude Code runs with its built-in tools off, so it gets facts about the code only from the graph tools.

## Storage

```text
<project>/.archeture/          in the repo, committed
  config.toml                  agent CLI
  doc.json                     sections, block order, deleted block IDs
  blocks/blk_4f2a.md           one file for each block: TOML front matter, then the body
  graph/graph.json             graphify-rs output
  export/                      exports (ignored by git)

<app data>/archeture/<project>-<hash>/    on this computer only, never in the repo
  comments/c_*.json            comment threads
  sessions/chat_*.jsonl        chat transcripts
  context.json                 the current selection
```

`<app data>/archeture/recent.json` holds the last 10 projects that you opened. `<app data>` is `~/.local/share` on Linux, `~/Library/Application Support` on macOS and `%APPDATA%` on Windows.

Each write goes to a temp file first. Then archeture renames the temp file over the target. The server watches these files, so agent writes show as they land.

## MCP tools

| Group | Tools |
| --- | --- |
| Read | `get_outline`, `get_block`, `get_context`, `get_comments` |
| Graph | `query_graph`, `get_node` |
| Guide | `get_guide` (writing, diagrams), `define_term` |
| Source | `read_file`: a project file with line numbers, for files that the user mentions with @. It refuses paths outside the project. |
| Generate | `generate_diagram` (component, dependency, class, sequence, dfd), `generate_table` (module, interfaces, stride, assets, traceability) |
| Write | `create_section`, `add_block`, `write_text`, `write_diagram`, `write_table`, `write_code`, `add_adr`, `set_render_type`, `add_code_ref`, `reply_comment` |
| Check | `validate` |

Each write tool needs the block's `rev`. If another writer changed the block, the call fails and returns the current content. Each tool result ends with the number of comments that wait for the agent.

The generate tools do not change a block that the user edited. Pass `force: true` to change it. **Regenerate from graph** in the block menu always runs the generator again.

`generate_diagram` with kind `class` makes a UML class diagram. It shows interfaces, methods, generalization (`<|--`), realization (`<|..`) and association (`-->`).

## Known limits

- graphify-rs does not emit inheritance edges. The class diagram reads the declaration line of each class to find its base types. This works for Java, Kotlin, C#, TypeScript and Python. It does not find Rust `impl Trait for Type` blocks.
- The class diagram shows methods only. The graph has no fields.
- The DFD and STRIDE tables sort components by folder name (for example `persistence` becomes a data store). The agent or the user corrects the result.
- Traceability matches the §2 concerns to sections and components by keywords.
- `archeture index` rebuilds the full graph each time.
- The Codex adapter follows the `codex exec --json` event format. It has no test against a real Codex install.
- The `tui` command is not in v1.

## Test

```sh
cargo test
```

## Credits

The app uses icons from [Lucide](https://lucide.dev) (`lucide-react`, ISC license).

## License

archeture is licensed under the MIT License. See `LICENSE`.
