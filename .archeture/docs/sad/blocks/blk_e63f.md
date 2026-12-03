+++
id = "blk_e63f"
section = "s4.3"
render_as = "deflist"
cites = ["src_doc_rs_doc", "src_doc_rs_block"]
origin = "agent"
rev = 4
+++

The class diagram shows the document model and its link to the code graph through cites.

Doc
: Doc is the open document. It holds the path of `.archeture/` and the loaded DocFile. `Doc::open` searches the start folder and its parents for `.archeture/doc.json`.

DocFile
: DocFile is the content of `doc.json`: the ordered sections and the IDs of deleted blocks. New blocks do not reuse a deleted ID, so an undo can restore only a block that this document deleted.

Section
: Section is one numbered heading of the SAD with the ordered IDs of its blocks. A section from the default outline that has blocks is required, and validate reports it when all its blocks are empty.

Block
: Block is one unit of content in its own Markdown file with TOML front matter. Its origin is user, agent or generated, and a user block is pinned. Its rev increments on each write, and `Doc::write` refuses a write with an old rev.

Graph
: Graph is the loaded code graph, with indexes of the edges in and out of each node. The MCP server and the app module reload it when the modification time of `graph.json` changes.

Node
: Node is one symbol or file in the code graph, with its source file and location. A block cites nodes by ID. If a cited node is not in the graph, the block status is stale.