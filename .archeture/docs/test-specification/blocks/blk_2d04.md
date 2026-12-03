+++
id = "blk_2d04"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-017` |
| Objective | A resolved comment is not on the page. |
| Condition | [COND-017](#id:COND-017) |
| Priority | Medium |
| Traces to | [web/src/Comments.tsx ln 109, col 1](code:web/src/Comments.tsx:109:1), [Section 4, Test model](#s4) |

#### Preconditions

- P1 has one open comment with the text `Check this`.
- The document has no other open comments.

#### Inputs

1. Select `Resolve` on the comment.
2. Reload the page.

#### Expected result

- After step 1, the page does not show the comment `Check this`.
- After step 2, the page does not show the comment `Check this`.

#### Status

Todo