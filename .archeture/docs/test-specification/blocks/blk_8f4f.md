+++
id = "blk_8f4f"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-033` |
| Objective | `archeture validate` reports a test procedure in Section 6 that names a test case that does not exist. |
| Condition | [COND-033](#id:COND-033) |
| Priority | Medium |
| Traces to | [src/doc.rs ln 639, col 5](code:src/doc.rs:639:5), [Section 4, Test model](#s4) |

#### Preconditions

- The preconditions of TC-032 are true, and the Condition row of `TC-001` is `[COND-001](#id:COND-001)`.
- `test-plan` has no case `TC-099`.
- The table in Section 6 of `test-plan` has one row. Its column Cases is `TC-001, TC-099`.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj --doc test-plan validate
   ```

2. In the browser, change the column Cases of the row to `TC-001`.
3. Run the command of step 1 again.

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, one line starts with `error: Section 6 Test procedures (` and ends with `TC-099 is not a test case`.
- After step 3, no line contains `is not a test case`.

#### Status

Todo
