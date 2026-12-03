+++
id = "blk_093f"
section = "s7.1"
render_as = "table"
cites = []
origin = "agent"
rev = 2
+++

| Asset | Location | Security property | Why it has value |
| --- | --- | --- | --- |
| Access token | Memory of the archeture open process, printed address | Confidentiality | It gives full use of the UI commands, which start agent runs and write files. |
| Document | `.archeture/doc.json` and `.archeture/blocks/` | Integrity | It is the product of the user and the agent, and it goes into the repository. |
| Code graph | `.archeture/graph/graph.json` | Integrity | The agent writes facts from it. A changed graph gives a wrong document. |
| Project source files | Project folder | Confidentiality, integrity | read_file and the graph expose them to the agent and through it to the model provider. |
| Comments and chat transcripts | App data folder | Confidentiality | They can hold review notes and code excerpts that the user did not commit. |
| Agent account session | Agent CLI configuration | Confidentiality | archeture starts the agent login and logout. A stolen session gives use of the paid plan. |
| Files outside the project | User home folder | Confidentiality, integrity | The agent shall not read or change them. |
