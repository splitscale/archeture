+++
id = "blk_c928"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-014` |
| Objective | The file list opens for @ only at the start of a word. |
| Condition | [COND-014](#id:COND-014) |
| Priority | Low |
| Traces to | [web/src/Chat.tsx ln 19, col 1](code:web/src/Chat.tsx:19:1), [web/src/Chat.tsx ln 28, col 1](code:web/src/Chat.tsx:28:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test project has the file `README.md` in its root folder.
- A new chat is open with an empty message box.

#### Inputs

1. Type `mail@README`.
2. Clear the message box and type `@README`.
3. Click `README.md` in the list.

#### Expected result

- After step 1, no file list shows.
- After step 2, the file list contains `README.md`.
- After step 3, the message box contains `@README.md` and then one space.

#### Status

Todo