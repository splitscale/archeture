+++
id = "blk_39a9"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-013` |
| Objective | After a stop, a waiting message is not sent. |
| Condition | [COND-013](#id:COND-013) |
| Priority | High |
| Traces to | [web/src/state.ts ln 642, col 1](code:web/src/state.ts:642:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The agent CLI is logged in.
- A new chat is open.

#### Inputs

1. Send `Write the numbers from 1 to 500, one in each line.`
2. Before the run ends, send `Reply with the word DONE.`
3. Before the run ends, select `Stop the agent`.
4. Wait 10 s.

#### Expected result

- After step 3, the state in the chat tab is `Failed or stopped`.
- After step 4, no second run has started.
- After step 4, the chat shows no reply to the message `Reply with the word DONE.`

#### Status

Todo