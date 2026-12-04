# Graph Report - archeture  (2026-12-04)

## Corpus Check
- 192 files · ~587,293 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2014 nodes · 3527 edges · 653 communities (161 shown, 492 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 56 edges (avg confidence: 0.73)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a1793bf5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Document CLI Test Cases
- Server Security Test Cases
- Graph Module Internals
- Conflict Resolution Tests
- Chat Log UI
- Agent Status UI
- Autosave and Settings Tests
- CLI Command Tests
- Shortcuts and Button Tests
- Undo and Move Tests
- Document Block UI
- Local App Data
- Agent CLI Adapter
- Header and Menus UI
- HTML and PDF Export
- Comments UI
- Rust Dependencies
- Class Diagram Model
- Chat Input Tests
- TypeScript Build Config
- Glossary Concepts
- Security Assets
- Interfaces View
- STRIDE Threats
- shadcn Config
- Agent Design Decisions
- Writing Guide Checks
- Web Runtime Dependencies
- Web Build Tooling
- System Context
- File Listing and Index Tests
- Contributor Docs and MCP
- Web Stack
- Block Storage Decision
- SAD Standards Basis
- Reference Standards
- Known Limits
- Module Dependencies
- Chat Run Sequence
- Chat Queue Tests
- App Screenshot
- Resource View
- Project Storage and Agents
- Web Package Scripts
- Chat State Machine
- Release Workflow
- Demo Video Plan
- MCP Protocol Decision
- Source Editor Procedure
- Chat Title and Links Tests
- Code Graph Watcher
- Deployment View
- Undo Procedure
- Settings Procedure
- SAD Metadata
- CLI Entry Dependencies
- Comments Procedure
- Save and Server Notices
- Storage Data Model
- Trust Boundary
- Local HTTP Server
- Code Highlighting
- Project Files Store
- Session Events
- Comment Threads
- Server Notice Procedure
- Block Revision Check
- @mermaid-js/layout-elk
- @blocknote/mantine
- @blocknote/react
- cn
- @fontsource-variable/inter
- install.sh script
- lucide-react
- @mantine/core
- mermaid
- prosemirror-state
- prosemirror-view
- tw-animate-css
- Favicon
- COND-001: Block deleted and restored wit
- COND-003: Undo refuses a block changed a
- COND-004: Block moves one place and stop
- COND-005: UI saves typed text without a 
- COND-009: Esc in source editor discards 
- COND-010: Message with only spaces is no
- COND-011: Chat title has at most 40 char
- COND-012: Message sent during a run wait
- COND-013: After a stop a waiting message
- COND-014: File list opens for @ only at 
- COND-015: Context label shows at most 24
- COND-016: UI refuses an empty comment
- COND-017: Resolved comment is not on the
- COND-018: Theme stays after a reload
- COND-019: Document table setting replace
- COND-020: Link to a document not in the 
- COND-022: Ctrl+/ opens and closes the sh
- COND-024: archeture new refuses an unkno
- COND-026: Two titles with the same folde
- COND-027: Two documents and no --doc opt
- COND-028: Server refuses a document ID w
- COND-029: A copy gets the title plus the
- COND-031: Server refuses an unknown rend
- COND-034: Export refuses more than one o
- COND-037: Index counts only non-ignored,
- COND-039: Server refuses a request with 
- COND-040: Server refuses a Host header n
- COND-041: Server refuses an API command 
- COND-045: Code mention opens the code vi
- Business Requirements Specification (BRS)
- Interface Specification
- Software Design Description (SDD)
- Software Requirements Specification (SRS)
- Diagrams
- Writing
- blk_2d4f.md
- Document kinds
- blk_0605.md
- blk_1071.md
- blk_2b90.md
- blk_2d04.md
- blk_2dcf.md
- blk_2f2e.md
- blk_31cb.md
- blk_39a9.md
- blk_46be.md
- blk_4cc1.md
- blk_4df4.md
- blk_4fa3.md
- blk_592e.md
- blk_684b.md
- blk_6aaa.md
- blk_720a.md
- blk_738f.md
- blk_7609.md
- blk_7e17.md
- blk_7eb8.md
- blk_83bb.md
- blk_8af9.md
- blk_8d2e.md
- blk_8f4f.md
- blk_91ac.md
- blk_9756.md
- blk_9e60.md
- blk_9f1b.md
- blk_ab38.md
- blk_afd1.md
- blk_b075.md
- blk_b483.md
- blk_bd6a.md
- blk_c176.md
- blk_c483.md
- blk_c8d0.md
- blk_c928.md
- blk_cb1a.md
- blk_d9cd.md
- blk_db7d.md
- blk_e382.md
- blk_eef3.md
- blk_f4f2.md
- blk_f5b9.md
- blk_fa9a.md
- blk_231f.md
- blk_294c.md
- blk_70bb.md
- blk_8661.md
- blk_a582.md
- blk_f129.md
- @mermaid-js/layout-elk
- UML Best Practice: 5 rules for better UML diagrams (Bellekens 2012)
- IEEE 1016-2009
- IEEE SA Standards Style Manual
- ISO/IEC/IEEE 42010:2022
- Model Context Protocol specification 2025-06-18
- archeture README.md and CONTRIBUTING.md
- SAD s1.4 References
- SEVOCAB
- Agent account session
- Code graph (.archeture/graph/graph.json)
- Comments and chat transcripts
- Document (.archeture/doc.json and blocks)
- SAD s7.1 Assets
- comrak
- graphify-rs
- merman
- notify
- rfd
- SAD s4.4 Dependency view
- toml
- Typst
- SAD s5 Element-view matrix
- Bundled UI assets indexed in the graph
- Codex adapter not tested against a real install
- DFD and STRIDE classified by folder name
- Full graph rebuild on each index
- No fields in the graph
- No inheritance edges in the graph
- No rev check on the outline
- Same-user trust for the HTTP server
- SAD s8 Known limitations
- Traceability matched by keywords
- Doc class
- DocFile class
- Graph class
- Node class
- SAD s4.3 Logical view (class diagram)
- Section class
- Agent CLI
- Block
- Chat run
- Cite
- Code graph
- DFD (data flow diagram)
- MCP (Model Context Protocol)
- Pinned block
- Render type
- Rev (block revision)
- SAD s1.3 Glossary
- SSE (server-sent events)
- STRIDE
- SAD sA Traceability
- SAD s4.2 Composition view descriptions
- Agent CLI interface
- CLI interface
- MCP tools interface
- UI commands interface (HTTP POST /api)
- UI events interface (SSE)
- UI files interface
- SAD s4.6 Interface view
- Agent CLI (external entity)
- Browser UI (external entity)
- Document store (data store)
- HTTP server (process)
- MCP server (process)
- Other web page (external entity)
- Project files (data store)
- Prompts flow (data flow)
- SAD s7.2 STRIDE and DFD matrix
- UI commands flow (data flow)
- agent module
- app module
- doc module
- files module
- graph module
- guide module
- local module
- main module
- mcp module
- render module
- SAD s4.2 Composition view (component diagram)
- web UI
- Composition viewpoint
- Context viewpoint
- Dependency viewpoint
- Information viewpoint
- Interaction viewpoint
- Interface viewpoint
- Logical viewpoint
- Resource viewpoint
- SAD s3 Viewpoints
- State dynamics viewpoint
- Agent changes only requested blocks
- Agent cannot read outside files or run other programs
- Binary parts and dependencies are clear
- Comments and chats stay out of the repository
- Document exports to PDF, Markdown and HTML
- Document shows code facts and stays current
- HTTP and MCP interfaces have known contracts
- Only the local user can use the HTTP server
- Runs on Linux and Windows with no runtime except an agent CLI
- SAD s2 Stakeholders and concerns
- Contributor
- Operator
- Security reviewer
- User (architect or developer)
- Agent CLI process
- File system
- archeture mcp process
- Model provider
- archeture open process
- SAD s4.9 Resource view (deployment)
- Web browser
- BLOCK
- DOC_JSON
- EVENT
- GRAPH_NODE
- MESSAGE
- SAD s4.5 Information view (ER diagram)
- SECTION
- SESSION
- THREAD
- Rev check on block write
- T1 DNS rebinding and forged commands to local HTTP server
- T3 Two writers overwrite a block
- T6 Prompt injection through model output
- T9 Agent reads files outside or secret files inside project
- STRIDE threat table
- ISO/IEC/IEEE 42010:2022
- Software Architecture Document v0.2.0
- STRIDE threat model
- clap
- doc module
- graph module
- graphify-rs
- main module (CLI dispatch)
- merman
- notify
- render module
- rfd
- toml
- Typst (typst-as-lib, typst-pdf)
- App data folder
- Web browser
- Model provider
- Project repository
- archeture system (context flowchart)
- User
- app module (chat run)
- Browser (chat client)
- doc module (block write)
- local module (session log)
- archeture mcp process
- Chat run sequence
- DOC_JSON (.archeture/doc.json)
- GRAPH_NODE
- Persistent data model
- SECTION
- SESSION (sessions/<chat id>.jsonl)
- THREAD (comments/<id>.json)
- Chat start sequence diagram
- MCP tools/call write_text
- New (chat state)
- Resumable (chat state)
- Running (chat state)
- File system
- archeture mcp process (deployment)
- archeture open process
- Model provider (deployment)
- Web browser (deployment)
- Agent CLI (data flow)
- Browser UI
- Data flow diagram with trust boundary
- Document store (.archeture/)
- HTTP server
- MCP server
- Model provider (data flow)
- Other web page
- Project files
- User computer trust boundary
- Security data flow flowchart
- Block (class)
- Document class diagram
- Doc
- DocFile
- Graph (code graph index)
- Node (code graph symbol)
- Section (class)
- Chat state descriptions
- Chat struct (app module)
- Resumable (state description)
- Host header check (127.0.0.1 or localhost with port)
- 256-bit token on /api requests
- archeture scope
- Agent CLI (context)
- App data folder (context)
- Web browser (context)
- Model provider (context)
- Project repository (context)
- archeture (context)
- User (context)
- Document metadata table
- TC-030: Server refuses a stale block rev
- TP-003: Test procedure for TC-010 to TC-015 (agent chat)
- TC-027: Command refuses to run without --doc when two documents exist
- TC-017: A resolved comment is not on the page
- TC-026: Titles with the same folder name get different document IDs
- TC-012: A message sent during a run waits its turn
- TC-024: new refuses an unknown document kind
- TC-013: A waiting message is not sent after stop
- TC-031: Server refuses an unknown render type
- TC-018: Theme stays after reload
- TC-034: export refuses two or no format options
- TC-028: Server refuses invalid or unknown document IDs
- TC-001: Undo restores a deleted block
- TC-009: Esc discards a source edit
- TC-041: Server refuses a GET on an API command
- TC-040: Server refuses a foreign Host header
- TC-016: UI refuses an empty comment and stores a comment with text
- TC-042: Server refuses an unknown API command
- TC-002: Undo with empty history
- TC-035: Markdown export content and block IDs
- TC-008: Conflict resolved by taking the new text
- TC-043: Code view refuses outside and missing paths, reads project file
- TC-025: Duplicate document title refused on new
- TC-033: Validate reports a procedure naming a missing case
- TC-038: Server listens on 127.0.0.1 only
- TC-032: Validate reports a non-mention Condition row
- TC-023: init refuses existing .archeture folder
- COND-002: Undo with empty history changes nothing
- COND-006: Ctrl+S saves typed text at once
- COND-007: In a conflict the user keeps the local text
- COND-008: In a conflict the user takes the new text
- COND-021: UI tells the user the server is not running
- COND-023: archeture init refuses a folder that has .archeture/
- COND-025: Server refuses a duplicate document title
- COND-032: Validate reports a case whose Condition mentions no Section 4 condition
- COND-033: Validate reports a procedure naming a missing case
- COND-035: Markdown export has title, block IDs and skips empty blocks
- COND-036: HTML export without output path writes to .archeture/export/
- COND-038: Server listens on 127.0.0.1 only and prints a token address
- COND-042: Server refuses an unknown API command
- COND-043: Code view refuses a file path outside the project
- COND-044: New document dialog refuses a duplicate title
- TC-044: New document dialog disables create buttons for duplicate title
- Conflict (block state)
- Notice (UI bottom message)
- Rev (block revision number)
- TC-036: HTML export default and explicit output path
- TC-021: UI reports server not running
- TC-003: Undo refuses a block that changed after the action
- TC-037: archeture index counts non-ignored code files only
- TC-019: Document table setting replaces the setting of one table
- TC-029: Copy of a document gets title with copy and number 2
- TC-014: File list opens for @ only at the start of a word
- TC-011: New chat title has at most 40 characters
- TC-045: Click on a code mention opens the code view at the line
- TC-039: Server refuses API requests without the right access token
- Test environment and prerequisites
- TC-005: UI saves typed text without a save command
- TC-015: Context label shows at most 24 characters of selected text
- TC-007: In a conflict, the user keeps the local text
- TC-022: Ctrl+/ opens and closes the keyboard shortcuts dialog
- TC-004: Block moves one place and stops at section ends
- COND-001
- COND-003
- COND-004
- COND-005
- COND-007
- COND-009
- COND-010
- COND-011
- COND-012
- COND-013
- COND-014
- COND-015
- COND-016
- COND-017
- COND-018
- COND-019
- COND-020
- COND-022
- COND-024
- COND-026
- COND-027
- COND-028
- COND-029
- COND-030
- COND-031
- COND-034
- COND-037
- COND-039
- COND-040
- COND-041
- COND-045
- Code watcher worker thread (code_worker)
- Local HTTP server (127.0.0.1, POST /api and GET /api/events)
- make build
- make dev DIR=<project>
- make install
- make release V=<version>
- make ui
- Mermaid.js diagrams with ELK layout (MIT)
- Preact with preact/compat aliasing of React
- shadcn/ui components on Base UI
- .archeture/ project storage layout
- Tailwind CSS v4
- IIBA BABOK Guide (BRD name, not a standard)
- IEEE 1362-1998 (Concept of Operations, replaced)
- Document kind as a data profile (TOML)
- Kind rollout order follows code graph support
- Parts of a document kind (outline, init, standard, prompt, validate, generators, export)
- Several documents per project (.archeture/docs/<id>/)
- Block render types (RENDER_TYPES)
- Test Plan is not a separate kind
- Traceability chain: BRS, SRS, test case, code
- IEEE 1016-2009 design viewpoints
- ISO/IEC/IEEE 42010:2022 (architecture description)
- STRIDE threat model (per element)
- SAD viewpoints and views 4.1 to 4.9
- IEEE 830-1998 (SRS, replaced by 29148)
- ISO/IEC/IEEE 29148:2018 (requirements engineering)
- IEEE 829-2008 (superseded by 29119)
- ISO/IEC/IEEE 29119-3:2021 (test documentation)
- SWEBOK Guide V4.0, Chapter 5 section 5.1.4
- Test case fields (section 5)
- Mouse-follow pointer track (setPointerTrack)
- No posting without explicit user approval
- OpenScreen 2.4.0 recording and editing app
- Vertical 9:16 Reels format and callout placement
- Demo storyboard (about 40 s)
- Agent CLI (Claude Code or Codex)
- archeture (product)
- AST-only graph build (no AI model)
- Claude Code CLI (claude)
- archeture ask
- archeture export
- archeture index
- archeture init
- archeture mcp
- archeture validate
- Code graph index
- Code watcher (rebuild 3 s after last change)
- Codex CLI (codex)
- .archeture/config.toml (agent, watch_code)
- Export to PDF, Markdown, HTML or print
- graphify-rs code indexer
- install.sh and install.ps1
- MCP server (archeture mcp)
- merman diagram renderer
- SEVOCAB term definitions (IEEE/ISO)
- Typst PDF engine
- Where the document lives (.archeture/docs)
- Write with agent (document generation)
- src/agent.rs opts
- src/app.rs (HTTP server)
- src/app.rs app
- src/app.rs chat
- src/app.rs handle
- src/app.rs send
- src/doc.rs block
- src/doc.rs doc
- Doc::write
- src/doc.rs docfile
- src/doc.rs section
- src/graph.rs dfd
- src/graph.rs edge
- src/graph.rs graph
- src/graph.rs node
- src/graph.rs rawgraph
- Five rules for UML diagrams (Bellekens)
- IEEE SA Standards Style Manual verbal forms (shall, should, may, can)
- Simplified Technical English structure
- src/index.css
- src/kinds/test-spec.toml
- src/local.rs local
- src/local.rs message
- src/local.rs thread
- src/main.rs (CLI)
- src/main.rs cli
- src/main.rs cmd
- src/main.rs main
- src/mcp.rs
- src/mcp.rs server
- src/mermaid.ts
- src/shortcuts.ts
- TC-001
- TC-002
- TC-003
- TC-004
- TC-005
- TC-006
- TC-007
- TC-008
- TC-011
- TC-012
- TC-013
- TC-014
- TC-015
- TC-019
- TC-020
- TC-021
- TC-022
- TC-039
- web/src (UI)
- web/src/RichEditor.tsx
- web/src/state.ts
- web/src/types.ts
- Sidebar.tsx
- Agent.tsx
- IconButton.tsx
- AgentFoot
- sendMessage
- mermaid.ts
- runOpts
- @base-ui/react
- [0.3.0] - 2026-12-03
- cn

## God Nodes (most connected - your core abstractions)
1. `Doc` - 70 edges
2. `update()` - 70 edges
3. `Graph` - 48 edges
4. `App` - 39 edges
5. `call()` - 36 edges
6. `call()` - 35 edges
7. `toast()` - 34 edges
8. `block()` - 34 edges
9. `Block` - 21 edges
10. `Local` - 21 edges

## Surprising Connections (you probably didn't know these)
- `web/index.html (Vite app entry)` --conceptually_related_to--> `Web app (web/, React-style TypeScript app)`  [INFERRED]
  web/index.html → CONTRIBUTING.md
- `call()` --calls--> `highlight()`  [INFERRED]
  src/app.rs → src/doc.rs
- `test_traceability()` --calls--> `field()`  [INFERRED]
  src/mcp.rs → src/doc.rs
- `declaration_line()` --calls--> `words()`  [INFERRED]
  src/graph.rs → src/doc.rs
- `test_traceability()` --calls--> `first_column()`  [INFERRED]
  src/mcp.rs → src/doc.rs

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Document and chat data model** — _archeture_docs_sad_blocks_blk_8211_doc_json, _archeture_docs_sad_blocks_blk_8211_section_entity, _archeture_docs_sad_blocks_blk_8211_block_entity, _archeture_docs_sad_blocks_blk_8211_graph_node, _archeture_docs_sad_blocks_blk_8211_thread, _archeture_docs_sad_blocks_blk_8211_message, _archeture_docs_sad_blocks_blk_8211_session, _archeture_docs_sad_blocks_blk_8211_event [EXTRACTED 1.00]
- **Security-relevant assets** — _archeture_docs_sad_blocks_blk_093f_access_token, _archeture_docs_sad_blocks_blk_093f_document_asset, _archeture_docs_sad_blocks_blk_093f_code_graph_asset, _archeture_docs_sad_blocks_blk_093f_project_source_files, _archeture_docs_sad_blocks_blk_093f_comments_chats_asset, _archeture_docs_sad_blocks_blk_093f_agent_session_asset [INFERRED 0.75]
- **Chat run participants** — _archeture_docs_sad_blocks_blk_a3a5_seq_chat_run, _archeture_docs_sad_blocks_blk_a3a5_browser_run, _archeture_docs_sad_blocks_blk_a3a5_app_module, _archeture_docs_sad_blocks_blk_a3a5_agent_cli_run, _archeture_docs_sad_blocks_blk_a3a5_mcp_run, _archeture_docs_sad_blocks_blk_a3a5_doc_run [EXTRACTED 1.00]
- **Trust boundary components** — _archeture_docs_sad_blocks_blk_c439_trust_boundary, _archeture_docs_sad_blocks_blk_c439_browser_ui, _archeture_docs_sad_blocks_blk_c439_http_server, _archeture_docs_sad_blocks_blk_c439_agent_cli, _archeture_docs_sad_blocks_blk_c439_mcp_server, _archeture_docs_sad_blocks_blk_c439_document_store [INFERRED 0.85]
- **Server guards on save_block and turn_into** — _archeture_docs_test_specification_blocks_blk_0605_tc_030, _archeture_docs_test_specification_blocks_blk_46be_tc_031, src_doc, src_app [INFERRED 0.75]
- **CLI document selection and export options** — _archeture_docs_test_specification_blocks_blk_2b90_tc_027, _archeture_docs_test_specification_blocks_blk_2dcf_tc_026, _archeture_docs_test_specification_blocks_blk_31cb_tc_024, _archeture_docs_test_specification_blocks_blk_4fa3_tc_028, _archeture_docs_test_specification_blocks_blk_4df4_tc_034 [INFERRED 0.75]
- **Agent chat run queue and stop** — _archeture_docs_test_specification_blocks_blk_1071_tc_010, _archeture_docs_test_specification_blocks_blk_2f2e_tc_012, _archeture_docs_test_specification_blocks_blk_39a9_tc_013 [INFERRED 0.75]
- **Local server access controls** — _archeture_docs_test_specification_blocks_blk_91ac_tc_038, _archeture_docs_test_specification_blocks_blk_7609_tc_042, _archeture_docs_test_specification_blocks_blk_8af9_tc_043, _archeture_docs_test_specification_blocks_blk_aa2d_cond_038, _archeture_docs_test_specification_blocks_blk_aa2d_cond_042, _archeture_docs_test_specification_blocks_blk_aa2d_cond_043 [INFERRED 0.75]
- **Duplicate document title guard** — _archeture_docs_test_specification_blocks_blk_8d2e_tc_025, _archeture_docs_test_specification_blocks_blk_ab38_tc_044, _archeture_docs_test_specification_blocks_blk_aa2d_cond_025, _archeture_docs_test_specification_blocks_blk_aa2d_cond_044 [INFERRED 0.85]
- **Conflict resolution** — _archeture_docs_test_specification_blocks_blk_adad_conflict, _archeture_docs_test_specification_blocks_blk_aa2d_cond_008, _archeture_docs_test_specification_blocks_blk_83bb_tc_008 [INFERRED 0.75]
- **Cases that trace to web/src/state.ts** — _archeture_docs_test_specification_blocks_blk_c176_tc_020, _archeture_docs_test_specification_blocks_blk_c483_tc_019, _archeture_docs_test_specification_blocks_blk_cb1a_tc_011, _archeture_docs_test_specification_blocks_blk_d9cd_tc_045, _archeture_docs_test_specification_blocks_blk_e382_tc_005, _archeture_docs_test_specification_blocks_blk_eef3_tc_015, _archeture_docs_test_specification_blocks_blk_f4f2_tc_007 [INFERRED 0.75]
- **Block editing and undo test cases** — _archeture_docs_test_specification_blocks_blk_b483_tc_003, _archeture_docs_test_specification_blocks_blk_fa9a_tc_004, _archeture_docs_test_specification_blocks_blk_e382_tc_005 [INFERRED 0.65]
- **Release pipeline from make release to published archives** — contributing_make_release, _github_workflows_release_tag_trigger, _github_workflows_release_build_matrix, _github_workflows_release_publish_github_release, readme_install_scripts [INFERRED 0.85]
- **Requirements traceability chain: BRS, SRS, Test Specification** — docs_kinds_brs, docs_kinds_srs, docs_kinds_test_spec [EXTRACTED 1.00]
- **Agent writing and diagram guides applied by MCP write tools** — src_guide_writing, src_guide_diagrams, contributing_mcp_tools [INFERRED 0.85]

## Communities (653 total, 492 thin omitted)

### Community 0 - "Document CLI Test Cases"
Cohesion: 0.07
Nodes (78): FnMut, atomic_write(), Block, check_render_type(), check_title(), cite_name(), cited(), default_kind() (+70 more)

### Community 1 - "Server Security Test Cases"
Cohesion: 0.11
Nodes (61): Arc, Mutex, R, Receiver, RecommendedWatcher, Sender, activate(), agent_entry() (+53 more)

### Community 2 - "Graph Module Internals"
Cohesion: 0.07
Nodes (47): Formatter, GroupEdge, Iterator, body(), check_mermaid(), class_diagram_has_uml_relations_and_renders(), code_files(), common_prefix() (+39 more)

### Community 3 - "Conflict Resolution Tests"
Cohesion: 0.05
Nodes (59): FloatingProps, SourceBody(), FieldMenu(), ICON, choose(), fieldOf(), FIELDS, fieldsExtension (+51 more)

### Community 4 - "Chat Log UI"
Cohesion: 0.08
Nodes (32): ChatLog(), ContextList(), Done(), duration(), Elapsed(), esc(), goToBlock(), Item (+24 more)

### Community 5 - "Agent Status UI"
Cohesion: 0.07
Nodes (52): BlockIssues(), byKey(), closeCard(), fixManually(), hints(), IssueCard(), IssueCounts(), IssueDescriptions() (+44 more)

### Community 6 - "Autosave and Settings Tests"
Cohesion: 0.25
Nodes (16): discuss(), generate(), linked(), Block, Option, PathBuf, Result, String (+8 more)

### Community 7 - "CLI Command Tests"
Cohesion: 0.29
Nodes (14): Cli, Cmd, export_to(), main(), metadata(), new_document(), Kind, Option (+6 more)

### Community 8 - "Shortcuts and Button Tests"
Cohesion: 0.12
Nodes (27): A, agentId(), AgentStatus, chatContext(), ContextMeter(), EFFORTS, MODELS, tokens() (+19 more)

### Community 9 - "Undo and Move Tests"
Cohesion: 0.17
Nodes (32): appendNotes(), busy, change(), deleteBlocks(), deselect(), duplicateBlock(), future, highlight() (+24 more)

### Community 10 - "Document Block UI"
Cohesion: 0.09
Nodes (31): Tooltip(), TooltipContent(), TooltipProvider(), TooltipTrigger(), DiagramBar(), Doc(), FIT, Outline() (+23 more)

### Community 11 - "Local App Data"
Cohesion: 0.16
Nodes (17): add_recent(), data_dir(), Local, Message, now(), rand_hex(), recent(), recent_path() (+9 more)

### Community 12 - "Agent CLI Adapter"
Cohesion: 0.13
Nodes (26): Send, account(), claude_stream_maps_to_events(), command(), configured(), find_exe(), login(), logout() (+18 more)

### Community 13 - "Header and Menus UI"
Cohesion: 0.29
Nodes (10): pick(), CodeBlock(), fitTextarea(), SourceEditor(), trackTextarea(), RichBlock(), pushCtx(), setCaret() (+2 more)

### Community 14 - "HTML and PDF Export"
Cohesion: 0.17
Nodes (26): AstNode, Options, block_html(), esc(), export_html(), export_html_of(), export_pdf(), exports_keep_boxes_and_drop_dead_mentions() (+18 more)

### Community 15 - "Comments UI"
Cohesion: 0.14
Nodes (15): SettingsItems(), DropdownMenuCheckboxItem(), DropdownMenuShortcut(), DropdownMenuSub(), DropdownMenuSubContent(), DropdownMenuSubTrigger(), Code(), applyTheme() (+7 more)

### Community 18 - "Chat Input Tests"
Cohesion: 0.09
Nodes (27): Button(), buttonVariants, Dialog(), DialogClose(), DialogContent(), DialogDescription(), DialogFooter(), DialogHeader() (+19 more)

### Community 19 - "TypeScript Build Config"
Cohesion: 0.10
Nodes (20): DOM, DOM.Iterable, ES2023, ./src/*, vite.config.ts, compilerOptions, isolatedModules, jsx (+12 more)

### Community 25 - "shadcn Config"
Cohesion: 0.07
Nodes (40): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+32 more)

### Community 27 - "Writing Guide Checks"
Cohesion: 0.24
Nodes (12): check_diagram(), check_text(), define(), has_word(), notes(), prose(), Block, Option (+4 more)

### Community 28 - "Web Runtime Dependencies"
Cohesion: 0.13
Nodes (15): @blocknote/core, class-variance-authority, @mantine/hooks, mermaid, preact, prosemirror-model, shiki, dependencies (+7 more)

### Community 29 - "Web Build Tooling"
Cohesion: 0.13
Nodes (15): @preact/preset-vite, tailwindcss, @tailwindcss/vite, @types/react, @types/react-dom, typescript, vite, devDependencies (+7 more)

### Community 31 - "File Listing and Index Tests"
Cohesion: 0.30
Nodes (9): complete(), list(), read(), Option, Path, Result, String, Vec (+1 more)

### Community 32 - "Contributor Docs and MCP"
Cohesion: 0.17
Nodes (12): Build, Contributing to archeture, Dev mode, Document kinds, Language and diagram guide, Make tasks, MCP tools, Release (+4 more)

### Community 35 - "SAD Standards Basis"
Cohesion: 0.22
Nodes (9): §3 viewpoints (init content), Conforms to, Generators, Metadata, Outline, Purpose, Software Architecture Document (SAD), Validate rules (+1 more)

### Community 41 - "App Screenshot"
Cohesion: 0.31
Nodes (10): Agent review chat panel (Write with agent), Agent selector (Claude Code) and Write with agent action, archeture binary, Composition tree diagram (binary to ten modules and web app), 4.2 Composition view section, Document outline sidebar (sections 1-A), Archeture architecture doc editor screenshot, Open comment: reason for single binary is not known (+2 more)

### Community 44 - "Web Package Scripts"
Cohesion: 0.22
Nodes (8): description, name, private, scripts, build, dev, typecheck, type

### Community 46 - "Release Workflow"
Cohesion: 0.33
Nodes (7): .github/workflows/release.yml, Release build matrix (linux-x86_64, windows-x86_64), GitHub release publish step, Version tag trigger (v*), Web app (web/, React-style TypeScript app), web/index.html (Vite app entry), web/src/main.tsx

### Community 47 - "Demo Video Plan"
Cohesion: 0.15
Nodes (12): Direction, How it is made, Look, Message, Pointer (post-process), Release video plan: archeture v0.3.0 (revised 2026-12-03), Rules, Shots (+4 more)

### Community 51 - "Code Graph Watcher"
Cohesion: 0.18
Nodes (10): Agent, Commands, Contributing, Credits, Features, Install, Known limits, License (+2 more)

### Community 62 - "Code Highlighting"
Cohesion: 0.17
Nodes (12): Conforms to, Generators, Links to other kinds (planned), Mapping to 29119-3 documents, Metadata, Outline, Purpose, Test case fields (§5) (+4 more)

### Community 69 - "@blocknote/mantine"
Cohesion: 0.32
Nodes (10): all(), creatable(), get(), Kind, KindSection, ready(), HashMap, Result (+2 more)

### Community 70 - "@blocknote/react"
Cohesion: 0.22
Nodes (9): Chat(), fit(), mentionAt(), useMentions(), Suggestions(), OtherOutline(), invoke(), setDraft() (+1 more)

### Community 72 - "cn"
Cohesion: 0.24
Nodes (17): hasNotes(), holdEarlyKeys(), JotBar(), KINDS, lineOf(), Note, NotesDock(), notesSection() (+9 more)

### Community 77 - "mermaid"
Cohesion: 0.39
Nodes (9): effortName(), modelName(), noteModel(), RunPickers(), setPref(), AgentRow(), notInstalled(), prefKey() (+1 more)

### Community 114 - "Business Requirements Specification (BRS)"
Cohesion: 0.20
Nodes (10): Business requirement fields, Business Requirements Specification (BRS), Conforms to, Generators, Metadata, Outline, Purpose, Related documents in 29148 (+2 more)

### Community 115 - "Interface Specification"
Cohesion: 0.22
Nodes (8): Conforms to, Generators, Interface Specification, Metadata, Outline, Purpose, Validate rules, What the code graph supplies

### Community 116 - "Software Design Description (SDD)"
Cohesion: 0.25
Nodes (8): Conforms to, Generators, Metadata, Outline, Purpose, Software Design Description (SDD), Validate rules, What the code graph supplies

### Community 117 - "Software Requirements Specification (SRS)"
Cohesion: 0.22
Nodes (9): Conforms to, Generators, Metadata, Outline, Purpose, Requirement fields (§3), Software Requirements Specification (SRS), Validate rules (+1 more)

### Community 118 - "Diagrams"
Cohesion: 0.25
Nodes (7): 1. Less is more, 2. No crossings, 3. Orthogonal lines, 4. Parents up, 5. Tidy up, Diagrams, UML

### Community 119 - "Writing"
Cohesion: 0.29
Nodes (6): Facts, Paragraphs, Sentences, Verbal forms (IEEE SA Standards Style Manual), Words, Writing

### Community 120 - "blk_2d4f.md"
Cohesion: 0.33
Nodes (5): 200 OK: the block as JSON, with "rev": 4, "html" and "status", 400 Bad Request: "Rev mismatch on blk_4f2a: you sent 3, the block is at 4. ...", MCP tool call: write a block (one JSON-RPC line on standard input), Result (one line on standard output), UI command: save a block (HTTP)

### Community 121 - "Document kinds"
Cohesion: 0.33
Nodes (6): Document kinds, Kinds, Parts of a kind, Sources for requirements documents, Sources for test documentation, Storage of several documents

### Community 122 - "blk_0605.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 123 - "blk_1071.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 124 - "blk_2b90.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 125 - "blk_2d04.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 126 - "blk_2dcf.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 127 - "blk_2f2e.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 128 - "blk_31cb.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 129 - "blk_39a9.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 130 - "blk_46be.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 131 - "blk_4cc1.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 132 - "blk_4df4.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 133 - "blk_4fa3.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 134 - "blk_592e.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 135 - "blk_684b.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 136 - "blk_6aaa.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 137 - "blk_720a.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 138 - "blk_738f.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 139 - "blk_7609.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 140 - "blk_7e17.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 141 - "blk_7eb8.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 142 - "blk_83bb.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 143 - "blk_8af9.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 144 - "blk_8d2e.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 145 - "blk_8f4f.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 146 - "blk_91ac.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 147 - "blk_9756.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 148 - "blk_9e60.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 149 - "blk_9f1b.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 150 - "blk_ab38.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 151 - "blk_afd1.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 152 - "blk_b075.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 153 - "blk_b483.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 154 - "blk_bd6a.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 155 - "blk_c176.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 156 - "blk_c483.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 157 - "blk_c8d0.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 158 - "blk_c928.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 159 - "blk_cb1a.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 160 - "blk_d9cd.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 161 - "blk_db7d.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 162 - "blk_e382.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 163 - "blk_eef3.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 164 - "blk_f4f2.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 165 - "blk_f5b9.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 166 - "blk_fa9a.md"
Cohesion: 0.40
Nodes (4): Expected result, Inputs, Preconditions, Status

### Community 173 - "@mermaid-js/layout-elk"
Cohesion: 0.11
Nodes (34): clearHistory(), redo(), travel(), undo(), App(), at(), onShortcut(), SelBar() (+26 more)

### Community 627 - "Sidebar.tsx"
Cohesion: 0.67
Nodes (3): highlighter(), LANGS, tokens()

### Community 628 - "Agent.tsx"
Cohesion: 0.10
Nodes (18): Direction, How it is made, Look, Message, Pointer (post-process), Release video plan: archeture v0.3.0 (revised 2026-12-03), Rules, Shots (+10 more)

### Community 630 - "AgentFoot"
Cohesion: 0.16
Nodes (26): refreshAgent(), refreshAgents(), AGENT_COLOR, AgentFoot(), agents(), at(), Avatar(), canRun() (+18 more)

### Community 631 - "sendMessage"
Cohesion: 0.29
Nodes (7): Meeting notes, Outline, Project Charter, Purpose, Sources, Trace forward into the BRS, Validate rules

### Community 632 - "mermaid.ts"
Cohesion: 0.09
Nodes (34): ConflictBar(), caretListeners, checkPrompt(), copyDoc(), darkQuery, drafts, editArea, finishEdit() (+26 more)

### Community 651 - "[0.3.0] - 2026-12-03"
Cohesion: 0.15
Nodes (12): [0.1.0] - 2026-12-01, [0.2.0] - 2026-12-02, [0.3.0] - 2026-12-03, Added, Added, Added, Changed, Changed (+4 more)

## Knowledge Gaps
- **894 isolated node(s):** `install.sh script`, `$schema`, `style`, `rsc`, `tsx` (+889 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **492 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Doc` connect `Document CLI Test Cases` to `Server Security Test Cases`, `Autosave and Settings Tests`, `CLI Command Tests`, `Agent CLI Adapter`, `HTML and PDF Export`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Why does `Graph` connect `Graph Module Internals` to `Server Security Test Cases`, `Autosave and Settings Tests`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **What connects `install.sh script`, `$schema`, `style` to the rest of the system?**
  _907 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Document CLI Test Cases` be split into smaller, more focused modules?**
  _Cohesion score 0.06597796143250689 - nodes in this community are weakly interconnected._
- **Should `Server Security Test Cases` be split into smaller, more focused modules?**
  _Cohesion score 0.10704225352112676 - nodes in this community are weakly interconnected._
- **Should `Graph Module Internals` be split into smaller, more focused modules?**
  _Cohesion score 0.07343660355708548 - nodes in this community are weakly interconnected._
- **Should `Conflict Resolution Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.05004389815627744 - nodes in this community are weakly interconnected._