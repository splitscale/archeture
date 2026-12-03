+++
id = "blk_afd1"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-036` |
| Objective | The HTML export writes `.archeture/export/<document ID>.html` without an output path, and the given file with one. |
| Condition | [COND-036](#id:COND-036) |
| Priority | Low |
| Traces to | [src/main.rs ln 214, col 1](code:src/main.rs:214:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- `/tmp/at-proj` has the document `sad`.
- The file `/tmp/at-proj/.archeture/export/sad.html` does not exist.
- The file `/tmp/out.html` does not exist.

#### Inputs

1. Run this command and record its output:

   ```sh
   archeture -C /tmp/at-proj --doc sad export --html
   ```

2. Run this command and record its output:

   ```sh
   archeture -C /tmp/at-proj --doc sad export --html -o /tmp/out.html
   ```

3. Open both files in a browser.

#### Expected result

- After step 1, the output is `Wrote /tmp/at-proj/.archeture/export/sad.html.` The path is the full path of the project folder.
- After step 2, the output is `Wrote /tmp/out.html.`
- In step 3, both files show the title of the document `sad`.

#### Status

Todo
