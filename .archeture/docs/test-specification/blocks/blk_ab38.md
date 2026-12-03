+++
id = "blk_ab38"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-044` |
| Objective | The New document dialog disables both create buttons for a title that another document has, and enables them for a new title. |
| Condition | [COND-044](#id:COND-044) |
| Priority | Medium |
| Traces to | [web/src/Docs.tsx ln 132, col 1](code:web/src/Docs.tsx:132:1), [web/src/Docs.tsx ln 24, col 1](code:web/src/Docs.tsx:24:1), [Section 4, Test model](#s4) |

#### Preconditions

- archeture shows a document of `/tmp/at-proj` in the browser.
- The project has a document with the title `Test Plan`.
- The project has no document with the title `Test Plan 2`.

#### Inputs

1. Click the document switcher in the header.
2. Select `New document…`.
3. Clear the field `Title` and type `test plan`.
4. Clear the field `Title` and type `Test Plan 2`.
5. Press Esc.

#### Expected result

- After step 3, the text below the field `Title` is `Another document has this title.`
- After step 3, the buttons `Create empty` and `Create and write with agent` are disabled.
- After step 4, the text below the field is `at-proj/.archeture/docs/test-plan-2/`.
- After step 4, both buttons are enabled.
- After step 5, the dialog is closed and the project has no document `Test Plan 2`.

#### Status

Todo
