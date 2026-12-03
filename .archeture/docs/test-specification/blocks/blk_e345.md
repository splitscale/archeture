+++
id = "blk_e345"
section = "s7"
render_as = "table"
cites = []
origin = "agent"
rev = 3
+++

| Item | Requirement | Reason or source |
| --- | --- | --- |
| Test project | A copy of a project folder with `README.md` and one document. The tester can restore the copy. | The cases change and delete blocks. |
| Test document | Section 1.1 and the blocks that the preconditions of each case name. | [Section 5, Test cases](#s5) |
| Absent document | The test project has no document with the ID `nodoc`. | Precondition of TC-020 |
| Build tools | Rust 1.95 or later and Node.js 20 or later. | `CONTRIBUTING.md` |
| Server | archeture on the computer of the tester. The server listens on `127.0.0.1` only. | `CONTRIBUTING.md` |
| Agent CLI | A supported agent CLI that is logged in. | TC-011, TC-012 and TC-013 start runs. |
| Keyboard | Ctrl and Alt on Linux and Windows. On macOS, the tester uses ⌘ and ⌥. | `web/src/shortcuts.ts ln 35, col 1` |
| Browser | The browsers and versions are not known. | The test approach does not give them. |
| Coverage tool | The tool is not known. | [Section 3, Test approach](#s3) |
