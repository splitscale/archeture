+++
id = "blk_bd6a"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-037` |
| Objective | `archeture index` counts a new code file that git does not ignore, and does not count one in an ignored folder or a hidden folder. |
| Condition | [COND-037](#id:COND-037) |
| Priority | Medium |
| Traces to | [src/graph.rs ln 114, col 1](code:src/graph.rs:114:1), [src/graph.rs ln 82, col 1](code:src/graph.rs:82:1), [src/files.rs ln 16, col 1](code:src/files.rs:16:1), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` and `git` are on the PATH.
- `/tmp/at-proj` is a git repository.
- `/tmp/at-proj/.gitignore` contains the line `ignored/`.
- The files `ignored/a.rs`, `.hidden/c.rs` and `extra.rs` do not exist in `/tmp/at-proj`.

#### Inputs

1. Run this command. Record the number in the output as N:

   ```sh
   archeture -C /tmp/at-proj index
   ```

2. Run these commands, then the command of step 1:

   ```sh
   mkdir -p /tmp/at-proj/ignored /tmp/at-proj/.hidden
   echo 'fn a() {}' > /tmp/at-proj/ignored/a.rs
   echo 'fn c() {}' > /tmp/at-proj/.hidden/c.rs
   ```

3. Run this command, then the command of step 1:

   ```sh
   echo 'fn b() {}' > /tmp/at-proj/extra.rs
   ```

#### Expected result

- After step 1, the output is `Indexed N code files.`
- After step 2, the output is `Indexed N code files.` with the same N.
- After step 3, the output is `Indexed N+1 code files.`

#### Status

Todo
