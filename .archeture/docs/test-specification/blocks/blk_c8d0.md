+++
id = "blk_c8d0"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-029` |
| Objective | A copy of a document gets the title of the original and the word `copy`, and the number 2 when that title is taken. |
| Condition | [COND-029](#id:COND-029) |
| Priority | Low |
| Traces to | [src/doc.rs ln 298, col 5](code:src/doc.rs:298:5), [web/src/Docs.tsx ln 24, col 1](code:web/src/Docs.tsx:24:1), [Section 4, Test model](#s4) |

#### Preconditions

- archeture shows the document `Test Plan` in the browser.
- The project has no document with the title `Test Plan copy` or `Test Plan copy 2`.

#### Inputs

1. Click the document switcher in the header.
2. Select `Duplicate`.
3. Record the text in the field `Title` of the dialog `Rename document`.
4. Click `Cancel`.
5. Select `Test Plan` in the document switcher.
6. Do steps 1 to 4 again.
7. Click the document switcher.

#### Expected result

- After step 3, the field `Title` shows `Test Plan copy`.
- In step 6, the field `Title` shows `Test Plan copy 2`.
- After step 7, the list `Documents in this project` contains `Test Plan`, `Test Plan copy` and `Test Plan copy 2`.

#### Status

Todo
