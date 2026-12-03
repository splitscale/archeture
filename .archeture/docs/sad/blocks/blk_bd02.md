+++
id = "blk_bd02"
section = "s4.8"
render_as = "diagram"
cites = []
origin = "agent"
rev = 2
+++

stateDiagram-v2
  [*] --> New : chat_start
  New --> Running : send
  Running --> Resumable : done with session
  Running --> New : done without session
  Resumable --> Running : send or compact
  Resumable --> New : chat_clear
  New --> [*] : chat_close
  Resumable --> [*] : chat_close
  Running --> [*] : chat_close