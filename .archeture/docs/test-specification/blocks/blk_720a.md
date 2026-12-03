+++
id = "blk_720a"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-040` |
| Objective | The server refuses a request whose Host header names a host other than 127.0.0.1 or localhost. |
| Condition | [COND-040](#id:COND-040) |
| Priority | High |
| Traces to | [src/app.rs ln 975, col 1](code:src/app.rs:975:1), [Section 4, Test model](#s4) |

#### Preconditions

- The preconditions of TC-039 are true.

#### Inputs

1. Run this command and record the status line and the body:

   ```sh
   curl -s -i -H "Host: example.com:8765" http://127.0.0.1:8765/
   ```

2. Run this command and record the status line:

   ```sh
   curl -s -i -H "Host: localhost:8765" http://127.0.0.1:8765/
   ```

#### Expected result

- After step 1, the status line contains `403 Forbidden`.
- After step 1, the body is `Use the address that archeture printed.`
- After step 2, the status line contains `200 OK`.

#### Status

Todo
