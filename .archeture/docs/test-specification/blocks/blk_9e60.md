+++
id = "blk_9e60"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-006` |
| Objective | Ctrl+S saves typed text at once. |
| Condition | [COND-006](#id:COND-006) |
| Priority | High |
| Traces to | [web/src/state.ts ln 333, col 1](code:web/src/state.ts:333:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- P1 is a prose block with the text `Alpha one`.

#### Inputs

1. Click at the end of the text in P1.
2. Type ` now`.
3. Press Ctrl+S.
4. Reload the page.

#### Expected result

- After step 3, a notice shows `Saved.`
- After step 4, P1 shows `Alpha one now`.

#### Status

Todo