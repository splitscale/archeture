+++
id = "blk_e63f"
section = "s4.3"
render_as = "deflist"
cites = ["src_doc_rs_doc", "src_doc_rs_block"]
origin = "user"
rev = 15
checked = "e811aa3442d29d07 07e4a1bf f4747fb5 fe5b9b09 e9722e9b b6af45f2 07e122f3 690da338 543b7e4a 563fe6ec 202e8007 821e2610 9ce0e362 b08bccf0 214b4d19 12d086b1 77fe5287 edd9e9a0 b2985e12 d18642ad 9d037988 33aaa41e 2db8ce12"

[prints]
src_doc_rs_block = "d92d52111da6ead2 Block src/doc.rs"
src_doc_rs_doc = "99611845441615ca Doc src/doc.rs"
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
