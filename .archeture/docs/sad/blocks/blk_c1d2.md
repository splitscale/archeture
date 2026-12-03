+++
id = "blk_c1d2"
section = "s4.9"
render_as = "diagram"
cites = []
origin = "agent"
rev = 2
+++

flowchart TB
  subgraph pc["User computer"]
    browser["Web browser"]
    open["archeture open"]
    agentp["Agent CLI process"]
    mcpp["archeture mcp"]
    fs[("File system")]
  end
  provider["Model provider"]
  browser -->|HTTP| open
  open -->|spawns| agentp
  agentp -->|spawns| mcpp
  open -->|files| fs
  mcpp -->|files| fs
  agentp -->|HTTPS| provider