+++
id = "blk_f6d5"
section = "s1.2"
render_as = "prose"
cites = []
origin = "user"
rev = 3
+++

archeture is one Rust binary that helps a user write a SAD for a software project. It indexes the project code into a code graph. An agent CLI reads the graph through the archeture MCP server and writes the document blocks. The user reads and edits the document in a local web app.

The scope of this document is the archeture binary and its web user interface (UI). It includes these parts:

* The command-line interface (CLI) in `src/main.rs`.
* The local HTTP server and the UI that it serves (`src/app.rs`, `web/src/`).
* The MCP server on standard input and output (`src/mcp.rs`).
* The document store, the code graph, the agent adapter, the renderer and the local app data.

The agent CLIs (Claude Code and Codex), the browser and the indexed project are external to the system. The bundled third-party files in `ui/assets/` are build output, and this document does not describe them.
