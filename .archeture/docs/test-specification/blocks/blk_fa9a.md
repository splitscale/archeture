+++
id = "blk_fa9a"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-004` |
| Objective | A block moves one place and stops at the first and last place of its section. |
| Condition | [COND-004](#id:COND-004) |
| Priority | Medium |
| Traces to | [web/src/actions.ts ln 92, col 1](code:web/src/actions.ts:92:1), [Section 4, Test model](#s4) |

#### Preconditions

- Section 1.1 has only two blocks.
- The first block is the prose block P1 with the text `Alpha one`.
- The second block is the prose block P2 with the text `Beta two`.

#### Inputs

1. Click the text of P1 and press Esc.
2. Press Alt+Up.
3. Press Alt+Down.
4. Press Alt+Down again.

#### Expected result

- After step 2, the order in Section 1.1 is P1, P2.
- After step 3, the order in Section 1.1 is P2, P1.
- After step 4, the order in Section 1.1 is P2, P1.

#### Status

Todo