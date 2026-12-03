+++
id = "blk_a582"
section = "s6"
render_as = "adr"
cites = []
origin = "agent"
rev = 1
+++

### ADR-006: Hand-written JSON-RPC for the MCP server

**Status:** accepted

**Context:** The MCP server needs only the tools capability on one transport, standard input and output.

**Decision:** Implement the JSON-RPC loop in about 60 lines in `mcp.rs` in place of the rmcp library.

**Rationale:** The comment in `mcp.rs` states the trade-off: the small loop is enough until the server needs resources, prompts or a second transport.

**Consequences:** The server supports initialize, ping, tools/list and tools/call. A switch to rmcp is necessary when the server needs another MCP feature.
