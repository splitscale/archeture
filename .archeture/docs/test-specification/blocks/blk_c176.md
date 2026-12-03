+++
id = "blk_c176"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 6
+++

| Key | Value |
| --- | --- |
| ID | `TC-020` |
| Objective | A link to a document that is not in the project shows a notice. |
| Condition | [COND-020](#id:COND-020) |
| Priority | Medium |
| Traces to | [web/src/state.ts ln 488, col 1](code:web/src/state.ts:488:1), [Section 4, Test model](#s4) |

#### Preconditions

- The project has no document with the ID `nodoc`.
- A prose block contains the link `[missing](#nodoc/s1)`.

#### Inputs

1. Click the link `missing`.

#### Expected result

- After step 1, a notice shows `The document nodoc is not in this project.`
- After step 1, the same document stays open.

#### Status

Todo