+++
id = "blk_684b"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-009` |
| Objective | Esc in the source editor discards the change. |
| Condition | [COND-009](#id:COND-009) |
| Priority | Medium |
| Traces to | [web/src/state.ts ln 296, col 1](code:web/src/state.ts:296:1), [web/src/Doc.tsx ln 491, col 1](code:web/src/Doc.tsx:491:1), [Section 4, Test model](#s4) |

#### Preconditions

D1 is a diagram block with this source:

```
flowchart TD
A --> B
```

#### Inputs

1. Put the pointer on D1 and select `Edit source`.
2. Add a new line with `B --> C` at the end.
3. Press Esc.
4. Select `Edit source` again.

#### Expected result

- After step 3, the diagram in D1 shows only the nodes A and B.
- After step 4, the source of D1 does not contain `B --> C`.

#### Status

Todo