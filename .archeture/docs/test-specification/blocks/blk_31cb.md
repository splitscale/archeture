+++
id = "blk_31cb"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-024` |
| Objective | `archeture new` refuses a document kind that does not exist and names the kinds that it accepts. |
| Condition | [COND-024](#id:COND-024) |
| Priority | Medium |
| Traces to | [src/kinds.rs ln 70, col 1](code:src/kinds.rs:70:1), [src/main.rs ln 205, col 1](code:src/main.rs:205:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project with one document.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj new foo
   ```

2. Run this command:

   ```sh
   archeture -C /tmp/at-proj list
   ```

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, the error output starts with `Error: Document kind foo does not exist. Use one of: `.
- The list after `Use one of:` contains `sad` and `test-spec`.
- After step 2, the output has one line. No document of the kind `foo` exists.

#### Status

Todo
