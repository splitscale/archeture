+++
id = "blk_a1e1"
section = "s4.1"
render_as = "diagram"
cites = []
origin = "agent"
rev = 4
generator = "generate_diagram:context:src/"
+++

flowchart TB
  user["User"]
  browser["Web browser"]
  sys(["archeture"])
  agent["Agent CLI"]
  provider["Model provider"]
  repo[("Project repository")]
  appdata[("App data folder")]
  user -->|runs| sys
  user -->|edits| browser
  browser -->|HTTP| sys
  sys -->|starts| agent
  agent -->|MCP| sys
  agent -->|prompts| provider
  sys -->|indexes| repo
  sys -->|stores| appdata