+++
id = "blk_9f1b"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 2
+++

| Key | Value |
| --- | --- |
| ID | `TC-023` |
| Objective | `archeture init` refuses a project folder that already has an `.archeture/` folder and does not change it. |
| Condition | [COND-023](#id:COND-023) |
| Priority | Medium |
| Traces to | [src/main.rs ln 95, col 1](code:src/main.rs:95:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project.
- `/tmp/at-proj/.archeture/` exists and has one document.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj list
   ```

2. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj init
   ```

3. Run the command of step 1 again.

#### Expected result

- After step 2, the exit status is not 0.
- After step 2, the error output is this line. The path is the full path of the project folder.

  ```text
  Error: /tmp/at-proj/.archeture already exists. To add a document, run `archeture new <kind>`.
  ```

- After step 3, the output is the same as after step 1.

#### Status

Todo
