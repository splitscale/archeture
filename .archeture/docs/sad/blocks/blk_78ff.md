+++
id = "blk_78ff"
section = "s2"
render_as = "table"
cites = []
origin = "agent"
rev = 2
+++

| Stakeholder | Concern | Addressed in |
| --- | --- | --- |
| User (architect or developer) | The document shows the facts of the code and stays current when the code changes. | 4.1, 4.2, 4.4, 5 |
| User (architect or developer) | The agent changes only the blocks that the user asks about and does not overwrite user edits. | 4.7, 4.8, 6 |
| User (architect or developer) | The document exports to PDF, Markdown and HTML. | 4.2, 4.6 |
| Contributor | The parts of the binary and their dependencies are clear. | 4.2, 4.3, 4.4 |
| Contributor | The HTTP and MCP interfaces have known contracts. | 4.6 |
| Security reviewer | Only the local user can use the HTTP server. | 7 |
| Security reviewer | The agent cannot read files outside the project or run other programs. | 7 |
| Security reviewer | Comments and chat transcripts do not go into the repository. | 4.5, 7 |
| Operator | The binary runs on Linux and Windows with no runtime other than an agent CLI. | 4.9 |
