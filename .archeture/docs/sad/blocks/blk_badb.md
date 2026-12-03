+++
id = "blk_badb"
section = "s4.7"
render_as = "sequence"
cites = []
origin = "agent"
rev = 2
+++

sequenceDiagram
  participant B as Browser
  participant A as app
  participant L as local
  participant G as Agent CLI
  participant M as archeture mcp
  participant D as doc
  B->>A: POST /api/chat_start
  A->>L: append_event(user)
  A->>G: spawn with prompt
  A-->>B: chat ID
  G->>M: tools/call write_text
  M->>D: write(id, rev)
  D-->>M: block at new rev
  M-->>G: result and style notes
  G-->>A: stream-json lines
  A->>L: append_event(text, tool)
  A-->>B: SSE chat events
  D-->>A: file change (notify)
  A-->>B: SSE block event