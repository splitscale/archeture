+++
id = "blk_592e"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "user"
rev = 35
+++

| Key        | Value                                                                                                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID         | `TC-001`                                                                                                                                                                                                  |
| Objective  | The user deletes a block and restores it with undo.                                                                                                                                                       |
| Condition  | [COND-001](#id:COND-001)                                                                                                                                                                                  |
| Priority   | High                                                                                                                                                                                                      |
| Traces to  | [web/src/actions.ts ln 68, col 1](code:web/src/actions.ts:68:1), [web/src/actions.ts ln 29, col 1](code:web/src/actions.ts:29:1), [Section 2, Test items and features](#s2), [Section 4, Test model](#s4) |

#### Preconditions

* The test document is open.
* Section 1.1 has the prose block P1 with the text `Alpha one`.
* The prose block P2 with the text `Beta two` follows P1.
* The page is newly loaded.

#### Inputs

1. Right-click P1.
2. Select `Delete`.
3. Click the heading of Section 1.1.
4. Press Ctrl+Z.

#### Expected result

* After step 2, P1 is not on the page.
* After step 2, a notice shows `Deleted the block. Press Ctrl+Z to undo.`
* After step 4, P1 is above P2 and has the text `Alpha one`.
* After step 4, a notice shows `Undid: delete block.`

#### Status

Todo
