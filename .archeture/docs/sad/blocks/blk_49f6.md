+++
id = "blk_49f6"
section = "s4.3"
render_as = "diagram"
cites = ["src_doc_rs_doc", "src_doc_rs_block", "src_doc_rs_docfile", "src_doc_rs_section", "src_graph_rs_graph", "src_local_rs_local", "src_mcp_rs_server", "src_app_rs_app", "src_app_rs_chat", "src_agent_rs_opts", "src_graph_rs_dfd", "src_graph_rs_edge", "src_graph_rs_node", "src_graph_rs_rawgraph", "src_local_rs_thread", "src_local_rs_message", "src_main_rs_cli", "src_main_rs_cmd"]
origin = "agent"
rev = 3
generator = "generate_diagram:class:src/"
+++

classDiagram
  class Doc {
    +dir: PathBuf
    +open()
    +write()
    +validate()
  }
  class DocFile {
    +deleted: Vec~String~
  }
  class Section {
    +id: String
    +num: String
    +required: bool
  }
  class Block {
    +id: String
    +render_as: String
    +origin: String
    +rev: u64
  }
  class Graph {
    +load()
    +query()
  }
  class Node {
    +id: String
    +source_file: String
  }
  Doc "1" --> "1" DocFile
  DocFile "1" --> "*" Section
  Section "1" --> "*" Block
  Block "*" --> "*" Node : cites
  Graph "1" --> "*" Node