+++
id = "blk_46be"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-031` |
| Objective | The server refuses a render type that it does not know and keeps the render type of the block. |
| Condition | [COND-031](#id:COND-031) |
| Priority | Medium |
| Traces to | [src/doc.rs ln 836, col 1](code:src/doc.rs:836:1), [src/app.rs ln 137, col 1](code:src/app.rs:137:1), [Section 4, Test model](#s4) |

#### Preconditions

- The preconditions of TC-030 are true.
- The block P1 has the render type `prose`.

#### Inputs

1. Run the command of step 1 of TC-030. Record the value of `rev` as R.
2. Run this command. Put the number R in place of `R`:

   ```sh
   curl -s -i -X POST -H "X-Archeture-Token: $TOKEN" -d '{"doc":"sad","id":"B","rev":R,"render_as":"chart"}' http://127.0.0.1:8765/api/turn_into
   ```

3. Run the command of step 1 of TC-030 again.

#### Expected result

- After step 2, the status line contains `400 Bad Request`.
- After step 2, the body starts with `Render type chart is not valid. Use one of: ` and the list contains `prose`.
- After step 3, `render_as` is `prose` and `rev` is R.

#### Status

Todo
