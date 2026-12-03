+++
id = "blk_aa2d"
section = "s4"
render_as = "table"
cites = []
origin = "agent"
rev = 3
+++

| ID | Feature | Condition |
| --- | --- | --- |
| COND-001 | web/src: block actions | The user deletes a block and restores it with undo. |
| COND-002 | web/src: block actions | Undo with an empty history changes nothing. |
| COND-003 | web/src: block actions | Undo refuses a block that changed after the action. |
| COND-004 | web/src: block actions | A block moves one place and stops at the first and last place of its section. |
| COND-005 | web/src: save | The UI saves typed text without a save command. |
| COND-006 | web/src: save | Ctrl+S saves typed text at once. |
| COND-007 | web/src: conflict | In a conflict, the user keeps the local text. |
| COND-008 | web/src: conflict | In a conflict, the user takes the new text. |
| COND-009 | web/src: source editor | Esc in the source editor discards the change. |
| COND-010 | web/src: chat | A message that has only spaces is not sent. |
| COND-011 | web/src: chat | The title of a new chat has at most 40 characters. |
| COND-012 | web/src: chat | A message that the user sends during a run waits for its turn. |
| COND-013 | web/src: chat | After a stop, a waiting message is not sent. |
| COND-014 | web/src: chat | The file list opens for @ only at the start of a word. |
| COND-015 | web/src: chat | The context label shows at most 24 characters of selected text. |
| COND-016 | web/src: comments | The UI refuses an empty comment and stores a comment with text. |
| COND-017 | web/src: comments | A resolved comment is not on the page. |
| COND-018 | web/src: settings | The theme stays after a reload. |
| COND-019 | web/src: settings | The document table setting replaces the setting of one table. |
| COND-020 | web/src: links | A link to a document that is not in the project shows a notice. |
| COND-021 | web/src: server connection | The UI tells the user that the server is not running. |
| COND-022 | web/src/components/ui: dialog | Ctrl+/ opens and closes the keyboard shortcuts dialog. |
| COND-023 | src: CLI init | `archeture init` refuses a project folder that already has `.archeture/`. |
| COND-024 | src: document kinds | `archeture new` refuses a kind that does not exist and names the kinds that it accepts. |
| COND-025 | src: document titles | The server refuses a new document whose title another document has, in any letter case. |
| COND-026 | src: document titles | Two titles with the same folder name get two different document IDs. |
| COND-027 | src: document selection | With two documents and no `--doc` option, a command refuses to run and lists the document IDs. |
| COND-028 | src: document selection | The server refuses a document ID that has characters other than letters, digits and hyphens. |
| COND-029 | src: document copy | A copy gets the title of the original and the word `copy`, and a number when that title is taken. |
| COND-030 | src: block store | The server refuses a block change with an old rev and returns the current content. |
| COND-031 | src: block store | The server refuses a render type that it does not know. |
| COND-032 | src: validation | `archeture validate` reports a test case whose Condition row mentions no condition of Section 4. |
| COND-033 | src: validation | `archeture validate` reports a test procedure that names a test case that does not exist. |
| COND-034 | src: export | `archeture export` refuses more than one format option and no format option. |
| COND-035 | src: export | The Markdown export starts with the title, marks each block with its ID and skips empty blocks. |
| COND-036 | src: export | The HTML export without an output path writes the file in `.archeture/export/`. |
| COND-037 | src: code graph | `archeture index` counts only the code files that git does not ignore and that are not in hidden folders. |
| COND-038 | src: local server | The server listens on 127.0.0.1 only and prints an address with an access token. |
| COND-039 | src: local server | The server refuses an API request that has no access token or a wrong one. |
| COND-040 | src: local server | The server refuses a request whose Host header names another host. |
| COND-041 | src: local server | The server refuses an API command that does not use POST. |
| COND-042 | src: local server | The server refuses an API command that does not exist. |
| COND-043 | src: project files | The code view refuses a file path outside the project. |
| COND-044 | web/src: documents | The New document dialog refuses a title that another document has. |
| COND-045 | web/src: code view | A code mention opens the code view and marks the mentioned line. |
