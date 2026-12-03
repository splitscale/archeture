+++
id = "blk_eef3"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-015` |
| Objective | The context label shows at most 24 characters of selected text. |
| Condition | [COND-015](#id:COND-015) |
| Priority | Low |
| Traces to | [web/src/state.ts ln 423, col 1](code:web/src/state.ts:423:1), [Section 4, Test model](#s4) |

#### Preconditions

- Section 1.1 has a prose block with the word `abcdefghijklmnopqrstuvwx` (24 characters).
- Section 1.1 has a prose block with the word `abcdefghijklmnopqrstuvwxy` (25 characters).

#### Inputs

1. Double-click the first word and select `Ask agent`.
2. Read the text label above the message box.
3. Close the chat.
4. Do steps 1 and 2 with the second word.

#### Expected result

- After step 2, the label is `“abcdefghijklmnopqrstuvwx”`.
- After step 4, the label is `“abcdefghijklmnopqrstuvwx…”`.

#### Status

Todo