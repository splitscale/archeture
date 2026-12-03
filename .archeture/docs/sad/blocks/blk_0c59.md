+++
id = "blk_0c59"
section = "s4.4"
render_as = "diagram"
cites = []
origin = "agent"
rev = 3
generator = "generate_diagram:dependency:src/"
+++

flowchart TB
  main["main"]
  app["app"]
  doc["doc"]
  render["render"]
  cgraph["graph"]
  clap["clap"]
  notify["notify"]
  rfd["rfd"]
  toml["toml"]
  comrak["comrak"]
  typst["Typst"]
  graphify["graphify-rs"]
  merman["merman"]
  main --> clap
  main --> app
  app --> notify
  app --> rfd
  doc --> toml
  doc --> cgraph
  render --> comrak
  render --> typst
  render --> cgraph
  cgraph --> graphify
  cgraph --> merman