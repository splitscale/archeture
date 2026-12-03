+++
id = "blk_7eb8"
section = "s5"
render_as = "keyvalue"
cites = []
origin = "agent"
rev = 1
+++

| Key | Value |
| --- | --- |
| ID | `TC-035` |
| Objective | The Markdown export starts with the document title, puts the block ID above each block and leaves out empty blocks. |
| Condition | [COND-035](#id:COND-035) |
| Priority | Medium |
| Traces to | [src/doc.rs ln 596, col 5](code:src/doc.rs:596:5), [Section 4, Test model](#s4) |

#### Preconditions

- `archeture` is on the PATH.
- `/tmp/at-proj` has the document `sad` with the title `Software Architecture Document`.
- The Project row of the metadata block of `sad` has the value V.
- Section 1.1 has the prose block P1 with the text `Alpha one`. `B1` is its block ID.
- Section 1.2 has the empty block E. `B2` is its block ID.

#### Inputs

1. Run this command:

   ```sh
   archeture -C /tmp/at-proj --doc sad export --md > /tmp/sad.md
   ```

2. Open `/tmp/sad.md` in a text editor.

#### Expected result

- The first line is `# Software Architecture Document: V`.
- The heading of Section 1 starts with `## 1 `.
- The heading of Section 1.1 starts with `### 1.1 `.
- The line `<!-- B1 -->` comes after the heading of Section 1.1. The next line is `Alpha one`.
- The file does not contain `<!-- B2 -->`.

#### Status

Todo
