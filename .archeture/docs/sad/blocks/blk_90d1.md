+++
id = "blk_90d1"
section = "s7.3"
render_as = "table"
cites = []
origin = "agent"
rev = 2
+++

| ID | Threat | STRIDE | Mitigation | Status |
| --- | --- | --- | --- | --- |
| T1 | A web page or a DNS rebinding attack sends commands to the local HTTP server as the user. | S, E | 256-bit token on each `/api` request, Host check for 127.0.0.1 or localhost with the port, no CORS headers. | Mitigated |
| T2 | Agent text or block text runs script in the UI (cross-site scripting). | T | comrak drops raw HTML. The Content-Security-Policy allows scripts only from the server. | Mitigated |
| T3 | Two writers overwrite each other's change to a block. | T | Rev check in `Doc::write`. Pinned user blocks for the generate tools. Atomic writes. | Mitigated for blocks. Changes to `doc.json` have no rev check. |
| T4 | Another local program reads the token from the terminal output or the process arguments. | I | None in archeture. The server trusts all processes of the same user. | Accepted |
| T5 | A client exhausts memory or threads of the HTTP server. | D | Body limit of 64 MiB, read timeout of 30 s, listener only on 127.0.0.1. | Partly mitigated. There is no limit on threads or connections. |
| T6 | Model output makes the agent CLI run programs or change project files (prompt injection through code or comments). | T, E | Claude Code runs with built-in tools off and only the archeture MCP tools allowed. Codex runs in the read-only sandbox. Each MCP write changes one block. | Mitigated |
| T7 | Document content and code go to the model provider. | I | The agent sees graph slices and files inside the project only. The user selects the agent CLI and its provider. | Accepted |
| T8 | A change to the document has no record of who made it. | R | Block origin (user, agent, generated) and rev. Chat transcripts log each tool call. git history of `.archeture/`. | Partly mitigated |
| T9 | The agent reads files outside the project or secret files inside it. | I | read_file refuses paths outside the canonical project root and files over 512 KB. It does not refuse secret files inside the project. | Partly mitigated |
| T10 | An ID in a request names a file outside the store (path traversal). | T | Block IDs shall match `blk_` and alphanumeric characters. Thread IDs shall match `c_` and hexadecimal digits. Restore accepts only IDs in the deleted list. | Mitigated |
