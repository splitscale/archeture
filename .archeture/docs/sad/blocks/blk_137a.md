+++
id = "blk_137a"
section = "s5"
render_as = "matrix"
cites = []
origin = "agent"
rev = 2
+++

| Element | 4.1 Context | 4.2 Composition | 4.3 Logical | 4.4 Dependency | 4.5 Information | 4.6 Interface | 4.7 Interaction | 4.8 State | 4.9 Resource |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| main | archeture | main |  | main |  | CLI |  |  | archeture open |
| app | archeture | app |  | app |  | UI commands, UI events | app | Chat states | archeture open |
| mcp | archeture | mcp |  |  |  | MCP tools | archeture mcp |  | archeture mcp |
| agent | archeture | agent |  |  |  | Agent CLI | app | Running | Agent CLI process |
| doc | Project repository | doc | Doc, DocFile, Section, Block | doc | DOC_JSON, SECTION, BLOCK |  | doc |  | File system |
| graph | Project repository | graph | Graph, Node | graph | GRAPH_NODE | MCP tools |  |  | archeture mcp |
| local | App data folder | local |  |  | THREAD, MESSAGE, SESSION, EVENT |  | local |  | File system |
| render | archeture | render |  | render |  | CLI (export) |  |  |  |
| web UI | Web browser | web UI |  |  |  | UI files | Browser |  | Web browser |
| Agent CLI (external) | Agent CLI |  |  |  |  | Agent CLI | Agent CLI |  | Agent CLI process |
