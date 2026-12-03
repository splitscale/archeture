+++
id = "blk_4cad"
section = "s1.3"
render_as = "table"
cites = []
origin = "agent"
rev = 2
+++

| Term | Definition |
| --- | --- |
| ADR | Architecture decision record. One block in §6 that gives a decision, its context, rationale and consequences. |
| Agent CLI | A command-line program that runs a large language model with tools. archeture supports Claude Code (`claude`) and Codex (`codex`). |
| Block | One unit of document content, stored as one Markdown file with TOML front matter in `.archeture/blocks/`. |
| Chat run | One agent CLI process that archeture starts for one user message. |
| Cite | A reference from a block to a code graph node ID. A block with a cite to a missing node is stale. |
| Code graph | The nodes (symbols, files) and edges (calls, uses, defines) that graphify-rs extracts from the project code. archeture stores it in `.archeture/graph/graph.json`. |
| CLI | Command-line interface. |
| DFD | Data flow diagram. |
| MCP | Model Context Protocol. A JSON-RPC 2.0 protocol that gives an agent access to tools. |
| Pinned block | A block with origin `user`. The generate tools do not overwrite it unless the caller sets `force`. |
| Render type | The form in which the UI shows a block: prose, table, diagram, sequence, code, adr, rows, cards, matrix, deflist or keyvalue. |
| Rev | The revision number of a block. Each write increments it. A write with an old rev fails. |
| SAD | Software Architecture Document. |
| SSE | Server-sent events. A one-way HTTP stream from the server to the browser. |
| STRIDE | Spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege. A threat classification. |
| UI | User interface. |
