+++
id = "blk_2b90"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-027` |
| Objective | With two documents and no `--doc` option, a command refuses to run and lists the document IDs. |
| Condition | [COND-027](#id:COND-027) |
| Priority | Medium |
| Traces to | [src/doc.rs ln 175, col 5](code:src/doc.rs:175:5), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project.
- The project has exactly two documents: `sad` of the kind `sad` and `test-plan` of the kind `test-spec`.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj export --md
   ```

2. Run this command and record its exit status:

   ```sh
   archeture -C /tmp/at-proj --doc test-plan export --md
   ```

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, the error output is `Error: This project has 2 documents. Give one with --doc: sad, test-plan.`
- After step 2, the exit status is 0.
- After step 2, the first line of the output starts with `# `.

#### Status

Todo
