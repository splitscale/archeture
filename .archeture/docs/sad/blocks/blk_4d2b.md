+++
id = "blk_4d2b"
section = "sA"
render_as = "table"
cites = []
origin = "agent"
rev = 3
generator = "generate_table:traceability:src/"
+++

| Concern (§2) | Satisfied by | View or section |
| --- | --- | --- |
| The document shows the facts of the code and stays current when the code changes. | graph, mcp (query_graph, generate tools), doc (cites, stale status, validate) | 4.2, 4.3, 6 ADR-002 |
| The agent changes only the blocks that the user asks about and does not overwrite user edits. | doc (rev check, pinned user blocks), mcp (one block for each write), agent (tool limits) | 4.7, 6 ADR-002, ADR-003 |
| The document exports to PDF, Markdown and HTML. | render (comrak, Typst), doc (export_md), main (export command) | 4.2, 4.4, 4.6 |
| The parts of the binary and their dependencies are clear. | All modules in `src/` | 4.2, 4.4 |
| The HTTP and MCP interfaces have known contracts. | app (UI commands, UI events), mcp (MCP tools) | 4.6 |
| Only the local user can use the HTTP server. | app (token, Host check, CSP, 127.0.0.1 listener) | 6 ADR-004, 7.3 T1, T4 |
| The agent cannot read files outside the project or run other programs. | agent (tool flags, read-only sandbox), files (root check) | 6 ADR-002, 7.3 T6, T9 |
| Comments and chat transcripts do not go into the repository. | local (app data folder) | 4.5, 6 ADR-005 |
| The binary runs on Linux and Windows with no runtime other than an agent CLI. | main, app (embedded UI), graph, render (linked libraries) | 4.4, 4.9, 6 ADR-001 |
