+++
id = "blk_2f2e"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-012` |
| Objective | A message that the user sends during a run waits for its turn. |
| Condition | [COND-012](#id:COND-012) |
| Priority | High |
| Traces to | [web/src/state.ts ln 610, col 1](code:web/src/state.ts:610:1), [web/src/state.ts ln 642, col 1](code:web/src/state.ts:642:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The agent CLI is logged in.
- A new chat is open.

#### Inputs

1. Send `Write the numbers from 1 to 100, one in each line.`
2. Before the run ends, send `Reply with the word DONE.`
3. Wait until both runs end.

#### Expected result

- After step 2, the first run continues.
- After the first run ends successfully, the UI starts the second run without user action.
- After step 3, the chat shows the message `Reply with the word DONE.`
- After step 3, the chat shows a reply to the message `Reply with the word DONE.`

#### Status

Todo