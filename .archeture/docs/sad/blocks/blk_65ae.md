+++
id = "blk_65ae"
section = "s4.6"
render_as = "table"
cites = []
origin = "agent"
rev = 2
+++

| Interface | Provider | Protocol | Operations | Contract |
| --- | --- | --- | --- | --- |
| CLI | main | Command line | init, index, open, mcp, ask, validate, export | `-C DIR` selects the project. validate exits with an error when it finds issues. export needs exactly one of `--md`, `--html` or `--pdf`. |
| UI files | app | HTTP GET on 127.0.0.1 | Any path outside `/api/` | Serves the embedded UI with a Content-Security-Policy header. The Host header shall name 127.0.0.1 or localhost with the server port. |
| UI commands | app | HTTP POST `/api/<command>`, JSON body | load, get_block, save_block, turn_into, regenerate, insert_block, delete_block, move_block, add_comment, chat_start, chat_send, chat_stop, export, open_project and others | The request shall carry the token in `X-Archeture-Token` or `?token=`. The body is at most 64 MiB. A result is JSON with status 200. An error is plain text with status 400. |
| UI events | app | HTTP GET `/api/events`, SSE | block, outline, comments, chat, agent | Needs the token. The server sends a ping comment every 15 s to find closed tabs. |
| MCP tools | mcp | JSON-RPC 2.0 on standard input and output | get_outline, get_block, query_graph, get_node, read_file, generate_diagram, generate_table, write_text, write_diagram, write_table, write_code, add_adr, add_block, create_section, add_code_ref, reply_comment, validate and others | Each write changes one block and needs its current rev. A stale rev fails with the current content. Each result ends with the count of comments that wait for the agent. |
| Agent CLI | agent | Child process, JSON lines on standard output | claude -p with stream-json, codex exec --json | archeture starts the agent CLI in the project folder with standard input closed. The agent adapter maps each output line to zero or more chat events and ends each run with one done event. |
