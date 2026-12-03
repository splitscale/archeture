+++
id = "blk_7e17"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-002` |
| Objective | Undo with an empty history changes nothing. |
| Condition | [COND-002](#id:COND-002) |
| Priority | Medium |
| Traces to | [web/src/actions.ts ln 15, col 1](code:web/src/actions.ts:15:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The page is newly loaded.
- No block is selected.

#### Inputs

1. Click the heading of Section 1.1.
2. Press Ctrl+Z.

#### Expected result

- After step 2, a notice shows `Nothing to undo.`
- After step 2, the blocks on the page and their order do not change.

#### Status

Todo