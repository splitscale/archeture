+++
id = "blk_f5b9"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-022` |
| Objective | Ctrl+/ opens and closes the keyboard shortcuts dialog. |
| Condition | [COND-022](#id:COND-022) |
| Priority | Low |
| Traces to | [web/src/Keys.tsx ln 12, col 1](code:web/src/Keys.tsx:12:1), [web/src/App.tsx ln 245, col 1](code:web/src/App.tsx:245:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- No dialog or menu is open.

#### Inputs

1. Press Ctrl+/.
2. Press Ctrl+/ again.

#### Expected result

- After step 1, a dialog with the title `Keyboard shortcuts` shows.
- After step 1, the dialog shows the groups `Document`, `Selected block`, `Diagram (zoom and pan in full screen)` and `Text`.
- After step 2, the dialog is not on the page.

#### Status

Todo