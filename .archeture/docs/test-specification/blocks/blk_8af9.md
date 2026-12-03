+++
id = "blk_8af9"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-043` |
| Objective | The code view command refuses a path outside the project and a file that does not exist, and reads a file in the project. |
| Condition | [COND-043](#id:COND-043) |
| Priority | Urgent |
| Traces to | [src/files.rs ln 102, col 1](code:src/files.rs:102:1), [src/app.rs ln 137, col 1](code:src/app.rs:137:1), [Section 4, Test model](#s4) |

#### Preconditions

- The preconditions of TC-039 are true.
- The file `/tmp/outside.txt` exists. It is outside the project folder `/tmp/at-proj`.
- The file `/tmp/at-proj/missing.rs` does not exist.
- The file `/tmp/at-proj/README.md` exists.

#### Inputs

1. Run this command and record the status line and the body:

   ```sh
   curl -s -i -X POST -H "X-Archeture-Token: $TOKEN" -d '{"path":"../outside.txt"}' http://127.0.0.1:8765/api/read_code
   ```

2. Run the command of step 1 with `{"path":"missing.rs"}` as the data.
3. Run the command of step 1 with `{"path":"README.md"}` as the data.

#### Expected result

- After step 1, the status line contains `400 Bad Request`.
- After step 1, the body is `File ../outside.txt is outside the project.`
- After step 2, the status line contains `400 Bad Request`.
- After step 2, the body is `File missing.rs does not exist.`
- After step 3, the status line contains `200 OK`.
- After step 3, the body is a JSON string. Its first line starts with `    1  ` and the first line of `README.md`.

#### Status

Todo
