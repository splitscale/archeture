# archeture

archeture writes a Software Architecture Document (SAD) with an AI agent. The tools index the code, query the graph, and generate and validate diagrams. The agent decides what to write.

The SAD follows ISO/IEC/IEEE 42010. The views follow the IEEE 1016 viewpoints. The threat model uses STRIDE per element.

archeture is one binary. It contains the native desktop window (GPUI, no web view), the MCP server, the code index (graphify-rs), the diagram renderer (merman) and the PDF engine (Typst). The only outside program is the agent CLI: Claude Code or Codex.

## Install

Pushing a `v*` tag makes the release workflow build the installers and attach them to the GitHub release: `.deb`, `.rpm` and `.AppImage` for Linux, `.exe` and `.msi` for Windows. Each installs the `archeture` command and an app menu entry. Started from the menu, or from a folder that is not a project, archeture asks for a project folder.

To install from source, run `make install`. It builds the binary and links it to `~/.local/bin/archeture`.

To build the Linux installers locally:

```sh
cargo install --locked cargo-packager cargo-generate-rpm
cargo packager --release --formats deb
cargo generate-rpm --output target/packages/
```

## Build

To build, you need Rust 1.95 or later. On Linux, GPUI also needs the X11, Wayland, xkbcommon and FreeType development packages. On Fedora:

```sh
sudo dnf install libxcb-devel libxkbcommon-devel libxkbcommon-x11-devel wayland-devel freetype-devel fontconfig-devel
```

Then run:

```sh
make build
```

The binary is `target/release/archeture`.

## Use

1. Go to the project folder and create the document:

   ```sh
   archeture init
   ```

2. Open the window:

   ```sh
   archeture open
   ```

3. Edit the document. Press Ctrl+S to save.
4. To check the document, run `archeture validate`.
5. To export, run `archeture export --pdf`.

## The window

The window shows the whole SAD as one document in a WYSIWYG block editor. The editor is [Velotype](https://github.com/manyougz/velotype), built on GPUI, vendored in `crates/velotype`.

- Text, headings, lists, task lists, quotes, tables, code and Mermaid diagrams are edited in place. A block can also switch to its Markdown source.
- The sidebar has an Outline tab with the document's headings. Empty sections show dimmer and stale sections show amber.
- Right-click a block for **Ask agent**, **Comment** and, for generated blocks, **Regenerate from graph**. Regenerate needs a saved document.
- **Ask agent** opens a chat window for that block. It shows the agent's text and each tool call. Send more messages in the same window to continue the conversation. **Stop** ends the run. Agent writes appear in the document when it has no unsaved edits.
- **Comment** opens the block's comment threads and adds a new one.
- The **archeture** menu has Validate, Export PDF, Export HTML, Export Markdown, and Ask agent about the whole document. Validate and Export use the saved document.
- Comment lines such as `<!-- blk_4f2a -->` mark where each block starts. Do not delete them. If a marker is missing, the save stops and nothing is written.
- When the agent changes a block and you have no unsaved edits, the window shows the change at once and keeps your scroll position.
- Ctrl+S writes only the blocks that changed, each with its rev check. If the agent changed a block after the window opened, that block is not overwritten, and a message names it. The other changes are saved.

## Commands

| Command | What it does |
| --- | --- |
| `archeture init` | Indexes the repo and creates `.archeture/` with the SAD outline. Fills metadata from `Cargo.toml`, `package.json` or the git remote. |
| `archeture index` | Rebuilds the code graph. |
| `archeture` or `archeture open` | Opens the native window on the project's document. Run `archeture init` first. |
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
| `make dev DIR=<project>` | Runs the window from a debug build on that project. |
| `make test` | Runs the tests. |
| `make lint` | Runs clippy and checks formatting. |
| `make fmt` | Formats the code. |
| `make install` | Builds, then links the binary to `~/.local/bin/archeture`. |
| `make uninstall` | Removes that link. |
| `make release V=0.1.1` | Sets the version, commits, tags `v0.1.1` and pushes. CI then builds the installers and publishes the release. |
| `make clean` | Removes the build output. |

## Dev mode

`make dev DIR=../accounting` runs the window from a debug build on that project.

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
- Comment threads cannot be replied to or resolved in the window yet, and the agent does not answer them from the window.
- The chat window shows agent text as Markdown source, without formatting.
- Agent writes show in the window only while it has no unsaved edits. If the agent changed other blocks than yours, save, and the window then shows the agent's changes. If it changed a block you also edited, the save names that block and keeps your text in the window. Copy your text, then close and open the window to see the agent's version.
- The block markers show as comment lines in the editor.
- Code blocks have no syntax colours. Velotype's highlighter needs tree-sitter 0.27, and the code index needs 0.26. Only one version can be in the binary.
- Velotype's File menu can open and save other Markdown files directly. Those saves do not go through the block rev check.

## Test

```sh
cargo test
```

## License

archeture is licensed under the MIT License. See `LICENSE`.

The vendored editor in `crates/velotype` keeps its own license, Apache-2.0, in `crates/velotype/LICENSE-APACHE`.

## Credits

The window's editor is [Velotype](https://github.com/manyougz/velotype) by manyougz (Apache-2.0), vendored in `crates/velotype` with its license file. The archeture changes to it are `src/embed.rs`, `src/lib.rs`, one line in `src/main.rs`, and the save hook in `src/editor/persistence.rs`.
