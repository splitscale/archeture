+++
id = "blk_2dcf"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-026` |
| Objective | Two document titles that give the same folder name get two different document IDs. |
| Condition | [COND-026](#id:COND-026) |
| Priority | Medium |
| Traces to | [src/doc.rs ln 161, col 1](code:src/doc.rs:161:1), [src/doc.rs ln 135, col 1](code:src/doc.rs:135:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project.
- The project has no document with the title `Test Plan` or `Test/Plan`.
- The folder `/tmp/at-proj/.archeture/docs/test-plan` does not exist.

#### Inputs

1. Run this command and record its output:

   ```sh
   archeture -C /tmp/at-proj new test-spec --title "Test Plan"
   ```

2. Run this command and record its output:

   ```sh
   archeture -C /tmp/at-proj new test-spec --title "Test/Plan"
   ```

3. Run this command:

   ```sh
   archeture -C /tmp/at-proj list
   ```

#### Expected result

- After step 1, the output is `Created /tmp/at-proj/.archeture/docs/test-plan.` The path is the full path of the project folder.
- After step 2, the output is `Created /tmp/at-proj/.archeture/docs/test-plan-2.`
- After step 3, one line starts with `test-plan` and ends with `Test Plan`.
- After step 3, one line starts with `test-plan-2` and ends with `Test/Plan`.

#### Status

Todo
