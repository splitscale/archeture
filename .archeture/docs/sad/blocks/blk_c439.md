+++
id = "blk_c439"
section = "s7.1"
render_as = "deflist"
cites = []
origin = "agent"
rev = 2
+++

The data flow diagram shows the trust boundary around the user computer and the data flows that cross it or end at a data store.

Other web page
: A page from another origin in the same browser can send requests to the local port. The server blocks it, because the page cannot read the token and a custom header needs a CORS preflight that the server never grants.

Model provider
: The model provider is outside the trust boundary. The agent CLI sends it prompts with document content and graph slices. archeture does not control what the provider stores.

User computer
: The trust boundary is the user account on one computer. All archeture processes run with the rights of the user, and the HTTP server listens only on 127.0.0.1.

Browser UI
: The browser UI sends commands with the token to the HTTP server. Its Content-Security-Policy allows scripts only from the server itself, and the render module drops raw HTML in block text.

HTTP server
: The HTTP server checks the Host header and the token on each `/api` request. It writes blocks to the document store and comments and chats to the app data folder, which the diagram leaves out.

Agent CLI
: The agent CLI turns model output into tool calls. Its output is not trusted, so archeture limits it to the MCP tools and, for Codex, to the read-only sandbox.

MCP server
: The MCP server checks each tool call. It refuses block IDs and thread IDs that do not match their pattern, and writes with an old rev.

Document store
: The document store is `.archeture/` in the project. The user commits it with the code, so its content becomes public with the repository.

Project files
: The MCP server reads project files for the read_file tool. It refuses paths outside the project root, also through `..` or a symbolic link, and files larger than 512 KB.