+++
id = "blk_231f"
section = "s6"
render_as = "adr"
cites = ["src_agent_rs_command"]
origin = "agent"
rev = 2
checked = "9febc4581524cb53 1d7ce91e b57e18f8 bf6fcb96 04fe18b9 d83ce4f3 ffb90fe6 aa9998be 51c2bc70 bab1d0b3 f0f07b23 714e4654 ab5a9a69 417bee14"

[prints]
src_agent_rs_command = "b6668f4d019d67e8 command() src/agent.rs"
+++

### ADR-002: The agent gets facts only from the graph tools

**Status:** accepted

**Context:** The agent CLI can read files, run shell commands and edit files with its built-in tools. The document shall describe the code from facts, and the agent shall change only document blocks.

**Decision:** Start Claude Code with `--tools ""`, `--strict-mcp-config` and `--allowedTools mcp__archeture`. Start Codex with the read-only sandbox. The MCP server gives graph queries, read_file inside the project root, and writes that change one block.

**Rationale:** The comment in `agent.rs` states that the agent gets facts from the graph tools only. A graph slice with a token budget costs fewer tokens than source files. Writes through the MCP server pass the rev check and the style checks.

**Consequences:** The agent cannot change code or run programs. The quality of the document depends on the graph. graphify-rs emits no inheritance edges and no fields, so the class diagrams are incomplete (see §8).
