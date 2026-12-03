+++
id = "blk_91ac"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-038` |
| Objective | The server listens on 127.0.0.1 only and prints an address that contains an access token. |
| Condition | [COND-038](#id:COND-038) |
| Priority | Urgent |
| Traces to | [src/app.rs ln 1078, col 1](code:src/app.rs:1078:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` and `curl` are on the PATH.
- The computer has a network address other than 127.0.0.1. L is that address, for example `192.168.1.20`.
- No program listens on port 8765.

#### Inputs

1. In a second terminal, run this command and record its output:

   ```sh
   archeture -C /tmp/at-proj open --no-browser --port 8765
   ```

2. Run this command. Put the address L in place of `L`. Record the exit status:

   ```sh
   curl -s --max-time 5 http://L:8765/
   ```

3. Run this command and record the status line:

   ```sh
   curl -s -i http://127.0.0.1:8765/
   ```

#### Expected result

- After step 1, the output has the line `archeture is running at:`.
- After step 1, the next address line starts with `http://127.0.0.1:8765/?token=` and has more characters after `token=`.
- After step 1, the output has the line `Press Ctrl+C to stop.`
- After step 2, the exit status is 7 (the connection fails).
- After step 3, the status line contains `200 OK`.

#### Status

Todo
