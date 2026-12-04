+++
id = "blk_a3a5"
section = "s4.7"
render_as = "deflist"
cites = ["src_app_rs_send"]
origin = "agent"
rev = 5
checked = "5fca4573df682cfa 29d93132 592ae44f 0f463f16 ea3d6e35 056a838c c4437726 0d2cb345 ca6522b9 f3a680e8 7d67d57b 0b2d2f04 77e88e7c ff5745d8 c2817003 a689573e 10e06e65 5d1d16ff f4747fb5 ddbef8f4 ef24b058"

[prints]
src_app_rs_send = "481be66988ccc955 send() src/app.rs"
+++

The sequence diagram shows one chat run: the user sends a message, and the agent changes one block through the MCP server.

Browser
: The browser sends the message, the selection and the model options in `POST /api/chat_start`. It shows the reply and the tool steps from the SSE chat events.

app
: The app module creates the chat, writes the user event and starts the agent CLI through the agent module. It returns the chat ID at once. A reader thread then turns each output line into events, and the app sends partial replies as HTML about 15 times a second.

local
: The local module appends each event as one JSON line to the session file. Only whole replies go to the file, so a reopened chat shows the same steps as the live chat.

Agent CLI
: The agent CLI runs headless with the archeture MCP server as its only tool source. For Claude Code, the built-in tools are off, so the agent gets facts from the graph tools only.

archeture mcp
: The agent CLI starts a second archeture process with the mcp command. This process opens the document for each tool call and returns style notes after each write.

doc
: The doc module checks the rev and writes the block file. The file watcher in the app process sees the change and sends a block event, so the browser shows the new content without a reload.
