+++
id = "blk_8d2e"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-025` |
| Objective | The server refuses a new document whose title another document of the project has, in any letter case and with extra spaces. |
| Condition | [COND-025](#id:COND-025) |
| Priority | High |
| Traces to | [src/doc.rs ln 146, col 1](code:src/doc.rs:146:1), [src/doc.rs ln 237, col 5](code:src/doc.rs:237:5), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- The folder `/tmp/at-proj` is a copy of the test project.
- The project has one document with the title `Software Architecture Document`.

#### Inputs

1. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj new test-spec --title "software architecture document"
   ```

2. Run this command and record its output and exit status:

   ```sh
   archeture -C /tmp/at-proj new test-spec --title "  Software   Architecture Document "
   ```

3. Run this command:

   ```sh
   archeture -C /tmp/at-proj list
   ```

#### Expected result

- After step 1, the exit status is not 0.
- After step 1, the error output is `Error: This project already has a document with the title software architecture document.`
- After step 2, the exit status is not 0.
- After step 2, the error output is `Error: This project already has a document with the title Software Architecture Document.`
- After step 3, the output has one line.

#### Status

Todo
