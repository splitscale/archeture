+++
id = "blk_c483"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 7
+++

| Key | Value |
| --- | --- |
| ID | `TC-019` |
| Objective | The document table setting replaces the setting of one table. |
| Condition | [COND-019](#id:COND-019) |
| Priority | Low |
| Traces to | [web/src/state.ts ln 153, col 1](code:web/src/state.ts:153:1), [web/src/state.ts ln 159, col 1](code:web/src/state.ts:159:1), [Section 4, Test model](#s4) |

#### Preconditions

- T1 is a table block.
- `Wrap all tables to fit` is off.
- The table width of T1 is `Overflow the document`.

#### Inputs

1. Right-click T1, then select `Table width` and `Wrap to fit the document`.
2. In `Settings`, set `Wrap all tables to fit` to on, then to off.
3. Right-click T1 and open `Table width`.

#### Expected result

- After step 3, the selected item in `Table width` is `Overflow the document`.

#### Status

Todo