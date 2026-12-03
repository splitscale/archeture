+++
id = "blk_e382"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-005` |
| Objective | The UI saves typed text without a save command. |
| Condition | [COND-005](#id:COND-005) |
| Priority | High |
| Traces to | [web/src/state.ts ln 325, col 1](code:web/src/state.ts:325:1), [web/src/state.ts ln 357, col 7](code:web/src/state.ts:357:7), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- P1 is a prose block with the text `Alpha one`.

#### Inputs

1. Click at the end of the text in P1.
2. Type ` saved`.
3. Wait 3 s.
4. Reload the page.

#### Expected result

- After step 4, P1 shows `Alpha one saved`.

#### Status

Todo