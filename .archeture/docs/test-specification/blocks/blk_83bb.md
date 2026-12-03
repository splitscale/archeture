+++
id = "blk_83bb"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 11
+++

| Key | Value |
| --- | --- |
| ID | `TC-008` |
| Objective | In a conflict, the user takes the new text. |
| Condition | [COND-008](#id:COND-008) |
| Priority | High |
| Traces to | [web/src/state.ts ln 376, col 1](code:web/src/state.ts:376:1), [web/src/RichEditor.tsx ln 254, col 1](code:web/src/RichEditor.tsx:254:1), [Section 4, Test model](#s4) |

#### Preconditions

- Two browser tabs, A and B, show the test document.
- C1 is a code block with the text `one`.

#### Inputs

1. In tab B, click at the end of the text in C1.
2. In tab A, replace the text of C1 with `from A` and press Ctrl+S.
3. In tab B, wait for the conflict bar.
4. In tab B, select `Use the new text`.
5. Reload both tabs.

#### Expected result

- After step 4, the conflict bar is not on the page.
- After step 4, C1 in tab B shows `from A`.
- After step 5, C1 in tab A shows `from A`.
- After step 5, C1 in tab B shows `from A`.

#### Status

Todo