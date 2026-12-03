+++
id = "blk_cb1a"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-011` |
| Objective | The title of a new chat has at most 40 characters. |
| Condition | [COND-011](#id:COND-011) |
| Priority | Low |
| Traces to | [web/src/state.ts ln 610, col 1](code:web/src/state.ts:610:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The agent CLI is logged in.

#### Inputs

1. In a new chat, send `1234567890123456789012345678901234567890` (40 characters).
2. In a second new chat, send `1234567890123456789012345678901234567890X` (41 characters).
3. Put the pointer on the title of each chat tab.

#### Expected result

- After step 3, the title of the first chat tab is `1234567890123456789012345678901234567890`.
- After step 3, the title of the second chat tab is `1234567890123456789012345678901234567890`.
- After step 3, the title of the second chat tab does not contain `X`.

#### Status

Todo