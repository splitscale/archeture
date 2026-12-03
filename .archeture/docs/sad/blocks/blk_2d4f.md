+++
id = "blk_2d4f"
section = "s4.6"
render_as = "code"
lang = "text"
cites = []
origin = "agent"
rev = 2
+++

# UI command: save a block (HTTP)
POST /api/save_block?token=<token> HTTP/1.1
Host: 127.0.0.1:<port>
Content-Type: application/json

{"id": "blk_4f2a", "rev": 3, "content": "New text"}

# 200 OK: the block as JSON, with "rev": 4, "html" and "status"
# 400 Bad Request: "Rev mismatch on blk_4f2a: you sent 3, the block is at 4. ..."

# MCP tool call: write a block (one JSON-RPC line on standard input)
{"jsonrpc": "2.0", "id": 7, "method": "tools/call",
 "params": {"name": "write_text",
            "arguments": {"block_id": "blk_4f2a", "rev": 4, "markdown": "New text"}}}

# Result (one line on standard output)
{"jsonrpc": "2.0", "id": 7,
 "result": {"content": [{"type": "text",
   "text": "Stored blk_4f2a at rev 5.\n\n[0 user comment(s) wait for the agent. ...]"}],
  "isError": false}}