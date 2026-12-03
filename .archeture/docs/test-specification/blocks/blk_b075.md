+++
id = "blk_b075"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-021` |
| Objective | The UI tells the user that the server is not running. |
| Condition | [COND-021](#id:COND-021) |
| Priority | High |
| Traces to | [web/src/state.ts ln 30, col 1](code:web/src/state.ts:30:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The tester can stop the archeture process.

#### Inputs

1. Stop the archeture process.
2. On the page, open `Settings` and select `Open folder…`.

#### Expected result

- After step 2, a notice shows `archeture is not running. Start it again with archeture open, then reload this page.`

#### Status

Todo