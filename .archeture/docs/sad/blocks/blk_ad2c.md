+++
id = "blk_ad2c"
section = "s4.5"
render_as = "deflist"
cites = ["src_local_rs_local"]
origin = "user"
rev = 6
checked = "ec560e9731ce0b2c cb7cb521 8f4d0710 1288c421 8eb23bad 8be4ebfb 2926750e 563fe6ec 4eba915c 9ce0e362 e67dcc3d 59cbe489 e611bc71 188fcc4d 1eaea3fc ccca3dfd 7e9336b1 1eea9b6c 35f2db0b d2a8d2a4 b0475c0b 53a457d7 1768666c 8eadf35a 79b0649f 0bbf30e1 c42d45b2"

[prints]
src_local_rs_local = "80d1f85a4daaacda Local src/local.rs"
+++

The entity-relationship diagram shows the persistent data of archeture and how the entities refer to each other. The document entities are in `.archeture/` in the repository. Threads and sessions are in the app data folder.

DOC_JSON
: `.archeture/doc.json` holds the ordered sections and the list of deleted block IDs. `Doc::save` writes it with an atomic write.

SECTION
: A section is an entry in `doc.json` with an ID, a number, a title, a required flag and the ordered IDs of its blocks.

BLOCK
: A block is the file `.archeture/blocks/<id>.md`. It has TOML front matter (render type, language, cites, origin, rev, generator) and a Markdown body. The ID has the form `blk_` and four hexadecimal digits, so a project can have about 65,000 blocks.

GRAPH_NODE
: A graph node is one node in `.archeture/graph/graph.json`, which graphify-rs writes. A block refers to nodes by ID in its cites list.

THREAD
: A thread is the file `comments/<id>.json` in the app data folder of the project. It holds the block ID, the quoted text and its offsets, the to_agent flag and the resolved flag.

MESSAGE
: A message is one entry in a thread, with the author (you or agent), the text and the time in seconds since the UNIX epoch.

SESSION
: A session is the file `sessions/<chat id>.jsonl` in the app data folder. Its first line holds the chat title.

EVENT
: An event is one JSON line in a session: user, session, text, tool, tool_result, done, cleared or compact. When the user reopens a chat, the app reads the last session event to resume the agent session.
