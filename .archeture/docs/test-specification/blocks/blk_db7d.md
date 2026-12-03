+++
id = "blk_db7d"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-039` |
| Objective | The server refuses an API request without the access token and with a wrong token, and accepts the right token. |
| Condition | [COND-039](#id:COND-039) |
| Priority | Urgent |
| Traces to | [src/app.rs ln 975, col 1](code:src/app.rs:975:1), [Section 4, Test model](#s4) |

#### Preconditions

- `curl` is on the PATH.
- This command runs in a second terminal:

  ```sh
  archeture -C /tmp/at-proj open --no-browser --port 8765
  ```

- The shell variable `TOKEN` holds the value after `token=` in the printed address.

#### Inputs

1. Run this command and record the status line and the body:

   ```sh
   curl -s -i -X POST http://127.0.0.1:8765/api/load
   ```

2. Run this command and record the status line and the body:

   ```sh
   curl -s -i -X POST -H "X-Archeture-Token: wrong" http://127.0.0.1:8765/api/load
   ```

3. Run this command and record the status line:

   ```sh
   curl -s -i -X POST -H "X-Archeture-Token: $TOKEN" http://127.0.0.1:8765/api/load
   ```

#### Expected result

- After step 1, the status line contains `403 Forbidden`.
- After step 1, the body is `The access token is missing or wrong. Open the address that archeture printed.`
- After step 2, the status line and the body are the same as after step 1.
- After step 3, the status line contains `200 OK`.

#### Status

Todo
