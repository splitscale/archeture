# archeture

archeture writes a Software Architecture Document (SAD) with an AI agent. The tools index the code, query the graph, and generate and validate diagrams. The agent decides what to write.

The SAD follows ISO/IEC/IEEE 42010. The views follow the IEEE 1016 viewpoints. The threat model uses STRIDE per element.

archeture is one binary. It contains the desktop window (Tauri 2), the MCP server, the code index (graphify-rs), the diagram renderer (merman) and the PDF engine (Typst). The only outside program is the agent CLI: Claude Code or Codex.

## Install

Each package installs the `archeture` command and adds archeture to the app menu.

| System | Package | Install |
| --- | --- | --- |
| Fedora, RHEL | `archeture-0.1.0-1.x86_64.rpm` | `sudo dnf install ./archeture-0.1.0-1.x86_64.rpm` |
| Debian, Ubuntu | `archeture_0.1.0_amd64.deb` | `sudo apt install ./archeture_0.1.0_amd64.deb` |
| Other Linux | `archeture_0.1.0_amd64.AppImage` | `chmod +x archeture_0.1.0_amd64.AppImage`, then run it |

To install only the command from source, run `cargo install --path .`. The binary goes to `~/.cargo/bin`.

## Build

To build, you need Rust 1.95 or later and Node.js 20 or later. On Linux, you also need the WebKitGTK 4.1 and GTK 3 development packages.

1. Build the rich editor bundle and the binary:

   ```sh
   make build
   ```

   `make build` runs `npm ci` and `npm run build` in `web/`, which writes the window into `ui/`, then `cargo build --release`. `ui/` is build output: run `make ui` before a plain `cargo build`.

2. Build the packages:

   ```sh
   npx @tauri-apps/cli@2 build
   ```

The packages go to `target/release/bundle/`. To make the Windows `.msi`, run step 2 on Windows, or push a `v*` tag so that `.github/workflows/release.yml` builds all the packages.

## Use

1. Start archeture from the app menu, or run `archeture` in a project folder.
2. If the window shows the start screen, click **Open folder…** and select the project folder. If the folder has no document, archeture indexes the code and creates `.archeture/`.

3. Select a block or some text, then click **Ask agent**. You can also click **+ New chat** in the bar at the bottom right.
4. To check the document, click **Validate**, or run `archeture validate`.
5. To export, click **Export**, or run `archeture export --pdf`.

## The window

| Area | What it does |
| --- | --- |
| Header | Project name, agent CLI, number of running chats, Validate, Export. |
| Outline | Sections with status (empty, draft, stale) and render type. Click a section to go to it. |
| Rich blocks | Prose, ADR, rows and cards blocks are always editable in BlockNote: formatting toolbar, slash menu (`/`), and a drag handle for the paragraphs inside the block. The handle menu has **Block actions…**, which opens the block menu. Changes save about a second after you stop typing. |
| Blocks | Click a table, diagram, code, matrix, key-value or definition-list block to edit its Markdown or Mermaid source. Click outside the block to save. Press Escape to cancel. Hover to see **+** (insert a block below) and **⋮⋮** (select, drag, or open the block menu). |
| Text selection | Ask agent, Comment, Highlight, Rewrite, Turn into. |
| Block menu | Ask agent, Comment, Highlight, Turn into, Regenerate from graph, Copy block link, Duplicate, Delete. |
| Comments | Threads stay next to their block. Use ✓ to resolve. Use ⋯ to ask the agent to answer. |
| Agent chat | A floating window that shows the transcript and the tool calls. Agent replies show as formatted Markdown. Context chips show the selection that goes with the next message. Click × on a chip to remove it. |
| Tab bar | One tab for each open chat. Minimize keeps the run going. × stops the run and closes the chat. |

If the agent changes a block while you edit it, your text stays in the editor. archeture does not replace the agent's change until you save again.

## Commands

| Command | What it does |
| --- | --- |
| `archeture init` | Indexes the repo and creates `.archeture/` with the SAD outline. Fills metadata from `Cargo.toml`, `package.json` or the git remote. |
| `archeture index` | Rebuilds the code graph. |
| `archeture` or `archeture open` | Opens the desktop window. If the folder has no document, the window shows the start screen. |
| `archeture mcp` | MCP server on stdio for an agent CLI. |
| `archeture ask "<message>" [--block <id>]` | One headless agent run without the window. |
| `archeture validate` | Finds views without a viewpoint, stale cites, empty required sections and diagrams that do not render. Exits with code 1 when it finds issues. |
| `archeture export --md \| --html \| --pdf [-o FILE]` | Writes the document. Markdown goes to standard output by default. HTML and PDF go to `.archeture/export/` by default. |

Use `-C DIR` with any command to run it in another folder.

## Make tasks

Run `make` to list the tasks.

| Task | What it does |
| --- | --- |
| `make build` | Builds the release binary. |
| `make dev DIR=<project>` | Dev mode. Edits in `ui/` reload the window in place. Edits to Rust code rebuild and restart the app. |
| `make run DIR=<project>` | Runs the window from a debug build, without reload. |
| `make test` | Runs the tests. |
| `make lint` | Runs clippy and checks formatting. |
| `make fmt` | Formats the code. |
| `make bundle` | Builds the installers in `target/release/bundle/`. |
| `make install` | Builds, then links the binary to `~/.local/bin/archeture`. |
| `make uninstall` | Removes that link. |
| `make release V=0.1.1` | Sets the version, commits, tags `v0.1.1` and pushes. CI then builds the installers and publishes the release. |
| `make clean` | Removes the build output. |

## The window code

`web/` is the whole window: one React app in TypeScript (`src/App.tsx`, `Doc.tsx`, `Comments.tsx`, `Chat.tsx`, `RichEditor.tsx`, the store in `state.ts`, and the backend data types in `types.ts`), styled with [Tailwind CSS](https://tailwindcss.com) v4, with [BlockNote](https://www.blocknotejs.org) (MPL-2.0) and its Mantine UI. It runs on Preact: Vite's Preact preset maps `react` and `react-dom` to `preact/compat`, so the code is written as React. `npm run build` type-checks with `tsc`, then Vite builds it into `ui/`, which Tauri embeds. `npm run typecheck` runs only the type check.

Rich blocks (prose, ADR, rows, cards) use BlockNote:

- The block's file stays Markdown. BlockNote's Markdown conversion is lossy: highlights (`==text==`), colors, underline and alignment have no Markdown form, so the toolbar and slash menu leave them out.
- After you edit a rich block, BlockNote rewrites its Markdown in its own style, for example `*` for list items and padded table cells.
- If the agent changes a block while you type in it, a bar asks whether to keep your text or use the new text.

## Dev mode

`make dev DIR=../accounting` starts the Tauri CLI in dev mode on that project:

- The CLI serves `ui/` from a dev server on port 1430. When you save a file in `ui/`, the window reloads. Rust does not rebuild.
- When you save a Rust file, the CLI rebuilds the app and starts it again.
- `npm run watch` in `web/` rebuilds `ui/` when you change the window code, and the window reloads.
- Debug builds have the web inspector. Right-click outside a block and select **Inspect Element**. A right-click on a block opens the block menu.

`.taurignore` keeps `ui/` and `web/` out of the Rust watcher.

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

`<app data>` is `~/.local/share` on Linux, `~/Library/Application Support` on macOS and `%APPDATA%` on Windows.

Each write goes to a temp file first. Then archeture renames the temp file over the target. The window watches these files, so agent writes show as they land.

## MCP tools

| Group | Tools |
| --- | --- |
| Read | `get_outline`, `get_block`, `get_context`, `get_comments` |
| Graph | `query_graph`, `get_node` |
| Generate | `generate_diagram` (component, dependency, class, sequence, dfd), `generate_table` (module, interfaces, stride, assets, traceability) |
| Write | `create_section`, `write_text`, `write_diagram`, `write_table`, `write_code`, `add_adr`, `set_render_type`, `add_code_ref`, `reply_comment` |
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

The window uses icons from [Lucide](https://lucide.dev) (`lucide-react`, ISC license).

## License

archeture is licensed under the MIT License. See `LICENSE`.
