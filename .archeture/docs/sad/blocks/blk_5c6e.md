+++
id = "blk_5c6e"
section = "s4.2"
render_as = "deflist"
cites = ["src_main_rs_main"]
origin = "agent"
rev = 3
+++

The component diagram shows the modules of the archeture binary and the two front ends that use the shared core.

web UI
: The web UI is a React app in `web/src/`, built into `ui/` and embedded in the binary. It shows the outline, the blocks, the comments and the agent chat. It calls the app module through `/api/<command>` requests.

main
: The main module parses the CLI with clap and runs one command: init, index, open, mcp, ask, validate or export. With no command, it starts the open command.

app
: The app module is the local HTTP server. It serves the embedded UI, runs the UI commands, starts chat runs and pushes events to the browser through SSE. It also watches `.archeture/` and the comments folder for file changes.

mcp
: The mcp module is the MCP server on standard input and output. It gives the agent the tools that read the graph and change one block at a time. A hand-written JSON-RPC loop of about 60 lines implements it, in place of the rmcp library.

agent
: The agent module builds the command line for Claude Code or Codex and starts the process. It turns the JSON output stream of the agent CLI into chat events (session, text, tool, tool_result, done).

local
: The local module stores the data that stays on the user computer: comment threads, chat sessions, the current selection and the recent-projects list.

doc
: The doc module is the document model and the block store in `.archeture/`. It creates the outline, checks the rev on each write, and validates and exports the document.

graph
: The graph module indexes the project with graphify-rs and loads `graph.json`. It answers graph queries, generates diagrams and tables, and checks Mermaid with merman.

render
: The render module turns blocks into HTML with comrak and the document into PDF with Typst. It drops raw HTML so that agent text cannot run script in the UI.

guide
: The guide module holds the writing guide, the diagram guide and the SEVOCAB glossary. It checks text and diagrams that the agent writes and returns style notes.

files
: The files module lists project files for `@` mentions and reads a file for the read_file tool. It refuses paths outside the project root.