+++
id = "blk_d9cd"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-045` |
| Objective | A click on a code mention opens the code view at the mentioned line and marks that line. |
| Condition | [COND-045](#id:COND-045) |
| Priority | Medium |
| Traces to | [web/src/state.ts ln 511, col 1](code:web/src/state.ts:511:1), [web/src/Docs.tsx ln 96, col 1](code:web/src/Docs.tsx:96:1), [Section 4, Test model](#s4) |

#### Preconditions

- archeture shows the test document in the browser.
- The file `src/files.rs` of the project has at least 134 lines.
- A prose block contains the mention `[files](code:src/files.rs:102:1)`.

#### Inputs

1. Click the mention `files`.
2. Scroll the code view from the top to the bottom.
3. Press Esc.

#### Expected result

- After step 1, a dialog with the title `src/files.rs` opens.
- After step 1, the dialog shows `Line 102, in the code as it is now.`
- In step 2, the first line number is 94 and the last line number is 134.
- In step 2, only the line with the number 102 has a marked background.
- After step 3, the dialog is closed.

#### Status

Todo
