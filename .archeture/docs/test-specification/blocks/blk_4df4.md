+++
id = "blk_4df4"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-034` |
| Objective | `archeture export` refuses two format options and no format option. |
| Condition | [COND-034](#id:COND-034) |
| Priority | Low |
| Traces to | [src/main.rs ln 95, col 1](code:src/main.rs:95:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- `/tmp/at-proj` has the document `sad`.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj --doc sad export --md --html
   ```

2. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj --doc sad export
   ```

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, the error output is `Error: Give one of --md, --html or --pdf.`
- After step 2, the exit status is not 0.
- After step 2, the error output is `Error: Give one of --md, --html or --pdf.`
- No file is added to `/tmp/at-proj/.archeture/export/`.

#### Status

Todo
