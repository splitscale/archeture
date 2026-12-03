+++
id = "blk_f4f2"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-007` |
| Objective | In a conflict, the user keeps the local text. |
| Condition | [COND-007](#id:COND-007) |
| Priority | High |
| Traces to | [web/src/state.ts ln 376, col 1](code:web/src/state.ts:376:1), [web/src/RichEditor.tsx ln 254, col 1](code:web/src/RichEditor.tsx:254:1), [Section 4, Test model](#s4) |

#### Preconditions

- Two browser tabs, A and B, show the test document.
- C1 is a code block with the text `one`.

#### Inputs

1. In tab B, click at the end of the text in C1.
2. In tab A, replace the text of C1 with `from A` and press Ctrl+S.
3. In tab B, wait for the conflict bar.
4. In tab B, select `Keep my text`.
5. Wait 2 s, then reload both tabs.

#### Expected result

- After step 3, tab B shows a conflict bar with the buttons `Keep my text` and `Use the new text`.
- After step 3, C1 in tab B shows `one`.
- After step 5, C1 in tab A shows `one`.
- After step 5, C1 in tab B shows `one`.

#### Status

Todo