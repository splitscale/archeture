+++
id = "blk_b483"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-003` |
| Objective | Undo refuses a block that changed after the action. |
| Condition | [COND-003](#id:COND-003) |
| Priority | High |
| Traces to | [web/src/actions.ts ln 101, col 7](code:web/src/actions.ts:101:7), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- Section 1.1 has the prose block P1 with the text `Alpha one`.
- The page is newly loaded.

#### Inputs

1. Right-click P1, then select `Turn into` and `Cards`.
2. Click at the end of the text in P1.
3. Type ` changed`.
4. Press Ctrl+S.
5. Press Esc.
6. Press Ctrl+Z.

#### Expected result

- After step 6, a notice shows `Cannot undo turn into. The block changed since then.`
- After step 6, P1 is a cards block.
- After step 6, P1 has the text `Alpha one changed`.

#### Status

Todo