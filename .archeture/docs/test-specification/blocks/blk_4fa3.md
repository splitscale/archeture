+++
id = "blk_4fa3"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-028` |
| Objective | The server refuses a document ID with characters other than letters, digits and hyphens, and an ID that names no document. |
| Condition | [COND-028](#id:COND-028) |
| Priority | High |
| Traces to | [src/doc.rs ln 192, col 5](code:src/doc.rs:192:5), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project with the document `sad`.
- The project has no document with the ID `nodoc`.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj --doc ../x export --md
   ```

2. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj --doc nodoc export --md
   ```

3. Run this command and record its exit status:

   ```sh
   archeture -C /tmp/at-proj --doc sad export --md
   ```

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, the error output is `Error: Document ID ../x is not valid.`
- After step 2, the exit status is not 0.
- After step 2, the first line of the error output is `Error: Document nodoc does not exist.`
- After step 3, the exit status is 0.

#### Status

Todo
