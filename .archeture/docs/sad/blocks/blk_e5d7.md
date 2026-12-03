+++
id = "blk_e5d7"
section = "s7.1"
render_as = "diagram"
cites = []
origin = "agent"
rev = 3
+++

flowchart TB
  page["Other web page"]
  provider["Model provider"]
  subgraph local["User computer"]
    ui["Browser UI"]
    http(("HTTP server"))
    agentp["Agent CLI"]
    mcps(("MCP server"))
    docs[("Document store")]
    src[("Project files")]
  end
  page -.->|blocked| http
  ui -->|commands| http
  http -->|spawns| agentp
  agentp -->|prompts| provider
  agentp -->|tools| mcps
  http -->|writes| docs
  mcps -->|writes| docs
  mcps -->|reads| src