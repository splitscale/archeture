+++
id = "blk_f8d3"
section = "s4.1"
render_as = "deflist"
cites = []
origin = "agent"
rev = 3
+++

The context diagram shows the system boundary of archeture and the external entities that it exchanges data with.

User
: The user runs the archeture CLI commands and edits the document in the browser. The user also selects the agent CLI in `.archeture/config.toml`.

Web browser
: The browser shows the UI that archeture serves on 127.0.0.1. It sends commands as HTTP POST requests and gets file and chat events through SSE.

archeture
: archeture is one binary with a local HTTP server, an MCP server, the code index and the renderers. The system is the subject of this document.

Agent CLI
: The agent CLI is Claude Code or Codex. archeture starts one agent CLI process for each chat run. The agent CLI calls the archeture MCP tools to read the graph and write blocks.

Model provider
: The model provider runs the language model that the agent CLI uses. archeture does not connect to it. Only the agent CLI does.

Project repository
: The project repository holds the code that archeture indexes. archeture also stores the document, the code graph and the agent configuration in its `.archeture/` folder.

App data folder
: The app data folder holds comments, chat transcripts, the current selection and the recent-projects list. These files stay on the user computer and do not go into the repository.