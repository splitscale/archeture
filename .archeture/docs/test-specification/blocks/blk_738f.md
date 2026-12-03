+++
id = "blk_738f"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-016` |
| Objective | The UI refuses an empty comment and stores a comment with text. |
| Condition | [COND-016](#id:COND-016) |
| Priority | High |
| Traces to | [web/src/Doc.tsx ln 533, col 1](code:web/src/Doc.tsx:533:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The test document has no open comments.
- P1 is a prose block.

#### Inputs

1. Right-click P1 and select `Comment`.
2. Type three spaces and press Enter.
3. Clear the field, type `Check this` and press Enter.

#### Expected result

- After step 2, the comment field stays open.
- After step 2, no comment shows beside P1.
- After step 3, a comment beside P1 shows the author `You`, the time `now` and the text `Check this`.

#### Status

Todo