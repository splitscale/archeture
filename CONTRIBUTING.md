# Contributing to archeture

This file tells you how to build archeture, run it in dev mode, and find your way in the code. For what archeture does and how to use it, read the [README](README.md).

## Build

To build, you need Rust 1.95 or later and Node.js 20 or later.

```sh
make build
```

`make build` runs `npm ci` and `npm run build` in `web/`, which writes the app into `ui/`. Then it runs `cargo build --release`, which embeds `ui/` in the binary. If `ui/` is missing, a plain `cargo build` embeds a page that tells you to run `make ui`.

To install your build, run `make install`. It links the binary to `~/.local/bin/archeture`. You can also run `make ui` and then `cargo install --path .`.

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

## Dev mode

`make dev DIR=../accounting` starts two servers on that project:

- archeture on port 7330.
- Vite on port 5173, with hot reload. Vite forwards `/api` to archeture.

archeture opens the Vite address in the browser. When you save a file in `web/`, the page updates in place. When you change Rust code, press Ctrl+C and run `make dev` again.

## Test

Run `make test` (or `cargo test`) for the Rust tests and `make lint` for clippy and the format check. Run `npm run typecheck` in `web/` to type-check the app.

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

## The server

The page talks to archeture over HTTP: `POST /api/<command>` runs a command, and `GET /api/events` is a stream of server-sent events (file and chat changes). The server listens on `127.0.0.1` only. The address that archeture prints contains a random access token, and each `/api` request must send it. A request whose `Host` header is not `127.0.0.1` or `localhost` gets a 403 error. Other web pages in the same browser therefore cannot use the server.

While a project is open, a worker thread watches the project's code (`src/app.rs`, `code_worker`). It watches each folder that holds a file that git does not ignore, one level deep, so `.git/`, `.archeture/`, `target/`, `node_modules/` and ignored build output such as `ui/` cost nothing. When no change comes for 3 seconds and a code file changed, appeared or went away, it rebuilds the graph. The new `graph.json` replaces the old one in one rename. The project watcher then sends a `graph` event, and the page reloads the document. `rebuild_graph` and `archeture index` send the same event. `watch_code = false` in `config.toml` turns the worker off. The graph build is AST only (graphify-rs), so the worker starts no AI model.

## Storage

```text
<project>/.archeture/          in the repo, committed
  config.toml                  agent CLI, watch_code, web
  docs.db                      SQLite, DELETE journal. docs: each document's JSON (kind, title,
                               links, sections, block order, ignored issues). blocks: each block's
                               TOML front matter, then the body. kinds: the project's own kinds,
                               and the icon and color of built-in ones, as TOML (src/kinds.rs).
                               seq tells the app what changed.
  export/                      exports (ignored by git)

<app data>/archeture/<project>-<hash>/    on this computer only, never in the repo
  comments/c_*.json            comment threads
  sessions/chat_*.jsonl        chat transcripts
  context.json                 the current selection
  graph/graph.json             graphify-rs output
  code.db                      code store: the graph and the search indexes
```

Projects of v0.6 and before kept each document in `docs/<id>/` and the graph in `graph/graph.json`. `doc::find_root` moves them on the first open: the files into docs.db in one transaction, removed only after the commit, and graph.json to the app data folder.

`<app data>/archeture/recent.json` holds the last 10 projects that you opened. `<app data>` is `~/.local/share` on Linux, `~/Library/Application Support` on macOS and `%APPDATA%` on Windows.

Each write goes to a temp file first. Then archeture renames the temp file over the target. The server watches these files, so agent writes show as they land.

## Document kinds

A kind is a TOML file in `src/kinds/`: the outline, the standard, the prompt of the agent and the first content. To add a kind, write the file and list it in `SOURCES` in `src/kinds.rs`. Rules that only one kind has are in `Doc::validate`. [docs/kinds](docs/kinds/README.md) describes each kind.

## MCP tools

| Group | Tools |
| --- | --- |
| Read | `get_outline`, `get_block`, `get_context`, `get_comments` |
| Docs as a graph | `doc_graph` (`src/docgraph.rs`): documents, sections, blocks in one line each, rows by ID (COND-001, TC-001) and the links between them (mentions, section links, code cites). A query returns the matching nodes, their neighbors and their sections. `archeture mcp` without `--doc`, in a project with several documents, is a reader: only the read tools, and `doc` on `get_outline` and `get_block` names any document |
| Graph | `query_graph`, `get_node`, `rebuild_graph`: indexes the code again and returns the counts of files, symbols and edges, and the time it took |
| Guide | `get_guide` (writing, diagrams), `define_term` |
| Source | `read_file`: a project file with line numbers, for files that the user mentions with @. It refuses paths outside the project. |
| Generate | `generate_diagram` (component, dependency, class, sequence, dfd), `generate_table` (module, interfaces, stride, assets, traceability, tests, untested, test_traceability) |
| Write | `create_section`, `add_block`, `write_text`, `write_diagram`, `write_table`, `write_code`, `add_adr` (SAD), `add_test_case` (Test Specification), `set_render_type`, `add_code_ref`, `remove_code_ref`, `reply_comment` |
| Ask | `ask_user`: questions with choices in the chat |
| Check | `validate` |

Each write tool needs the block's `rev`. If another writer changed the block, the call fails and returns the current content. Each tool result ends with the number of comments that wait for the agent.

The generate tools do not change a block that the user edited. Pass `force: true` to change it. **Regenerate from graph** in the block menu always runs the generator again.

`generate_diagram` with kind `class` makes a UML class diagram. It shows interfaces, methods, generalization (`<|--`), realization (`<|..`) and association (`-->`).

## Release

Run `make release V=<version>`, for example `make release V=0.2.1`. It sets the version in `Cargo.toml`, commits, tags `v<version>` and pushes. The `release` workflow then builds the Linux and Windows archives, runs the tests, and publishes them on a GitHub release. The install scripts (`install.sh` and `install.ps1`) download the archive of the latest release.
