+++
id = "blk_49f6"
section = "s4.3"
render_as = "diagram"
cites = ["src_doc_rs_doc", "src_doc_rs_block", "src_doc_rs_docfile", "src_doc_rs_section", "src_graph_rs_graph", "src_local_rs_local", "src_mcp_rs_server", "src_app_rs_app", "src_app_rs_chat", "src_agent_rs_opts", "src_graph_rs_dfd", "src_graph_rs_edge", "src_graph_rs_node", "src_graph_rs_rawgraph", "src_local_rs_thread", "src_local_rs_message", "src_main_rs_cli", "src_main_rs_cmd"]
origin = "agent"
rev = 4
generator = "generate_diagram:class:src/"
checked = "afda56144f1cf675 4109704c 1f3d79dd 412436a4 633670e9 d06caefc a9c9fa2b 612503fb 650cd2c5 a71b4b74 36a29c69 37950184 f84d1ec0 f34c906a 36a29c69 2c4bad94 2210e370 6d61cb2b 540622cf 70f271e9 6c4596c3 988e0a15 36a29c69 5ef48753 2737885d 56800cef 8d15d3ba 5bc86d32 a39df750"

[prints]
src_agent_rs_opts = "5300bc4850f2dbee Opts src/agent.rs"
src_app_rs_app = "6f75f1955e14d274 App src/app.rs"
src_app_rs_chat = "24ecbe372eff3e07 Chat src/app.rs"
src_doc_rs_block = "d92d52111da6ead2 Block src/doc.rs"
src_doc_rs_doc = "99611845441615ca Doc src/doc.rs"
src_doc_rs_docfile = "0de41e7dc1ec2de8 DocFile src/doc.rs"
src_doc_rs_section = "e226401d30d73717 Section src/doc.rs"
src_graph_rs_dfd = "69f3e24e301e4487 Dfd src/graph.rs"
src_graph_rs_edge = "49bc8ca7968e841a Edge src/graph.rs"
src_graph_rs_graph = "7c900467851bea37 Graph src/graph.rs"
src_graph_rs_node = "0d90ba4a064d7b03 Node src/graph.rs"
src_graph_rs_rawgraph = "393e78834d6e31d1 RawGraph src/graph.rs"
src_local_rs_local = "80d1f85a4daaacda Local src/local.rs"
src_local_rs_message = "cce6085f9453a8df Message src/local.rs"
src_local_rs_thread = "06adda7e28e2315a Thread src/local.rs"
src_main_rs_cli = "ce24180b4a9cef74 Cli src/main.rs"
src_main_rs_cmd = "e209152ab7db5bc3 Cmd src/main.rs"
src_mcp_rs_server = "a7fa7490c429cb0a Server src/mcp.rs"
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