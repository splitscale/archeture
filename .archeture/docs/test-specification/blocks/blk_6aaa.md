+++
id = "blk_6aaa"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-041` |
| Objective | The server refuses an API command that uses GET in place of POST. |
| Condition | [COND-041](#id:COND-041) |
| Priority | Low |
| Traces to | [src/app.rs ln 975, col 1](code:src/app.rs:975:1), [Section 4, Test model](#s4) |

#### Preconditions

- The preconditions of TC-039 are true.

#### Inputs

1. Run this command and record the status line and the body:

   ```sh
   curl -s -i "http://127.0.0.1:8765/api/load?token=$TOKEN"
   ```

#### Expected result

- The status line contains `405 Method Not Allowed`.
- The body is `Use POST.`

#### Status

Todo
