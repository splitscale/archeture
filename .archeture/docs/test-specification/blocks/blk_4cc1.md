+++
id = "blk_4cc1"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-018` |
| Objective | The theme stays after a reload. |
| Condition | [COND-018](#id:COND-018) |
| Priority | Low |
| Traces to | [web/src/state.ts ln 135, col 1](code:web/src/state.ts:135:1), [Section 4, Test model](#s4) |

#### Preconditions

- The test document is open.
- The theme is `Light`.

#### Inputs

1. Open `Settings` and select `Dark`.
2. Reload the page.
3. Open `Settings`.

#### Expected result

- After step 1, the `html` element of the page has the class `dark`.
- After step 2, the `html` element of the page has the class `dark`.
- After step 3, `Dark` is the selected theme.

#### Status

Todo