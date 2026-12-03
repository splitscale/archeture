+++
id = "blk_3b7e"
section = "s8"
render_as = "rows"
cites = []
origin = "agent"
rev = 2
+++

- **No inheritance edges in the graph.** graphify-rs does not emit inheritance edges. The class diagram reads declaration lines to find base types, and it does not find Rust `impl Trait for Type` blocks.
- **No fields in the graph.** The generated class diagram shows methods only. Attributes come from the agent or the user.
- **DFD and STRIDE by folder name.** The generated DFD and STRIDE tables classify components by folder name. The agent or the user shall correct the result.
- **Traceability by keywords.** The traceability table matches the §2 concerns to sections and components by keywords. It can miss a match or report a false match.
- **Full graph rebuild.** `archeture index` rebuilds the full graph each time, in about 1 s for 200 files. The time for a large repository is not measured.
- **Codex adapter not tested.** The Codex adapter follows the `codex exec --json` event format. It has no test against a real Codex install.
- **Block ID space.** A block ID has four hexadecimal digits, so a project can have about 65,000 block IDs. Deleted IDs stay reserved.
- **No rev check on the outline.** add_block, move_block, delete_block and create_section change `doc.json` with no rev check. Two writers can lose a change to the outline.
- **No limit on threads.** The HTTP server starts one thread for each connection and one agent process for each chat run, with no upper limit.
- **Same-user trust.** Any process of the same user can read the token from the terminal or the process list and use the HTTP server.
- **Bundled assets in the graph.** The indexer includes the built files in `ui/assets/`. They add noise to graph queries and generated diagrams.