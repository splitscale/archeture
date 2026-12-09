<p align="center">
  <a href="https://github.com/splitscale/archeture">
    <img src="./docs/readme/hero.webp" alt="Archeture provides deterministic code mapping, IEEE-aligned templates, and AI-assisted writing to keep your codebase 99% documented. The app window shows the Software Architecture Document with code chips, surrounded by the code peek, the New document dialog, the meeting notes, the drift warning and the agents menu, on a dark pixel sea." />
  </a>
</p>

<p align="center"><a href="https://github.com/splitscale/archeture/releases/latest"><img src="./docs/readme/icon-download.svg" width="12" height="12"/> Download</a> · <a href="#installation"><img src="./docs/readme/icon-terminal.svg" width="12" height="12"/> Install</a> · <a href="docs/kinds/README.md"><img src="./docs/readme/icon-book.svg" width="12" height="12"/> Document kinds</a> · <a href="CONTRIBUTING.md"><img src="./docs/readme/icon-code.svg" width="12" height="12"/> Contributing</a> · <a href="LICENSE"><img src="./docs/readme/icon-scale.svg" width="12" height="12"/> MIT License</a></p>

<br />

# Why archeture

Docs fall out of date the day after they are written, because nothing ties them to the code. archeture ties them in three ways:

- **Deterministic code mapping.** archeture indexes your code into a graph from the syntax tree, with no AI model, so the same code always gives the same map. Each statement in a document links to the code it describes. When that code changes, the text gets a warning.
- **IEEE-aligned templates.** The documents follow the standards your reviewers know: a charter, a BRD and an StRD before the build, then the SRS, the architecture (ISO/IEC/IEEE 42010), the design (IEEE 1016), the interfaces and the tests (ISO/IEC/IEEE 29119-3).
- **AI-assisted writing.** Claude Code or Codex writes the sections from the graph, and helps you fix the text that no longer matches the code.

Each block is one Markdown file in `.archeture/`, so the docs change in the same pull request as the code.

<a href="docs/kinds/README.md"><img src="./docs/readme/icon-star.svg" width="14" height="14"/> See every document kind and the standard it follows</a>

<br />

# Installation

### <img src="./docs/readme/icon-terminal.svg" width="14" height="14"/> Linux

The script puts `archeture` in `~/.local/bin`:

```sh
curl -fsSL https://raw.githubusercontent.com/splitscale/archeture/main/install.sh | sh
```

### <img src="./docs/readme/icon-terminal.svg" width="14" height="14"/> Windows

The script puts `archeture.exe` in `%LOCALAPPDATA%\Programs\archeture` and adds that folder to your `PATH`:

```powershell
irm https://raw.githubusercontent.com/splitscale/archeture/main/install.ps1 | iex
```

Both scripts install the latest release. Set `ARCHETURE_VERSION` (for example `0.5.0`) for another release, or `ARCHETURE_DIR` for another folder. You can also download the archive for your system from [the releases](https://github.com/splitscale/archeture/releases/latest) and put `archeture` on your `PATH`.

After installing, the scripts send one anonymous event with your OS, architecture, archeture version and whether the install ran in CI, so we can count installs. The stats server keeps the country and city it reads from your IP address, but not the address itself. archeture itself sends nothing. Set `DO_NOT_TRACK=1` or `ARCHETURE_NO_TELEMETRY=1` to skip it.

### <img src="./docs/readme/icon-sparkles.svg" width="14" height="14"/> Connect an agent

The agent needs the Claude Code CLI (`claude`, the $20 Pro plan is enough) or the Codex CLI (`codex`), installed and logged in:

```sh
claude auth login
```

### <img src="./docs/readme/icon-rocket.svg" width="14" height="14"/> Write your first document

```sh
cd path/to/your/project
archeture init      # indexes the code and creates .archeture/ with an empty SAD
archeture           # opens the app in the browser
```

Press **Write with agent** at the foot of the side bar. The agent reads the code graph and writes the empty sections, and the chat shows each step. To add another document, click the new-document icon beside the project name. To build archeture from source, see [CONTRIBUTING.md](CONTRIBUTING.md).

<br />
<br />

# Everything you need

**Your docs don't do this.** archeture writes the documents from your code, keeps each statement linked to the code it describes, and tells you when the two drift apart. Here is a tour.

<table align="center">
  <tr>
    <td width="50%">
      <img src="./docs/readme/edge-living.webp" alt="Code links. Links each statement to the code it describes. The 4.2 Composition view in the app: under the paragraph about the web UI, a chip for the web/src/ folder, and under main, a chip for main() at src/main.rs:96." />
      <p><b>Code links.</b> Links each statement to the code it describes.</p>
    </td>
    <td width="50%">
      <img src="./docs/readme/edge-peek.webp" alt="Code preview. Shows the code without leaving the page. Hovering the main() chip opens src/main.rs at line 96 with syntax colors, and Open the code, Copy path and Detach." />
      <p><b>Code preview.</b> Shows the code without leaving the page.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/readme/edge-drift.webp" alt="Outdated text alert. Flags text when its code changes. A warning on a block that was edited since it was checked against main() in src/main.rs, with Check with agent, Explain and Go to problem." />
      <p><b>Outdated text alert.</b> Flags text when its code changes.</p>
    </td>
    <td width="50%">
      <img src="./docs/readme/edge-kinds.webp" alt="Standard templates. Document templates aligned with ISO/IEC/IEEE standards. The New document dialog lists the kinds in life-cycle order, each with what it is and when it is the right choice." />
      <p><b>Standard templates.</b> Document templates aligned with ISO/IEC/IEEE standards.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/readme/edge-notes.webp" alt="Meeting notes capture. Turns client meeting notes into a charter. The meeting notes bar of a Project Charter: a note, a question, a risk and an out-of-scope item, each with its icon, and a budget line being typed." />
      <p><b>Meeting notes capture.</b> Turns client meeting notes into a charter.</p>
    </td>
    <td width="50%">
      <img src="./docs/readme/edge-agents.webp" alt="Agent usage and default. Shows Claude Code and Codex remaining usage and default agent. The agents menu in the side bar: remaining usage for each agent, Claude Code signed in and set as the default, Codex ready, and Settings." />
      <p><b>Agent usage and default.</b> Shows Claude Code and Codex remaining usage and default agent.</p>
    </td>
  </tr>
</table>

<br />

# How it works

- **The graph.** archeture reads the syntax tree of each file (graphify-rs), so the same code always gives the same graph. It uses no AI model, so a rebuild costs no tokens. While the app runs, a worker rebuilds the graph 3 seconds after the code changes.
- **The links.** A block links to the code it makes a claim about. archeture keeps a fingerprint of that code without comments, blank lines and indentation, so a move or a reformat changes nothing. When what the code does changes, or the code goes, the text gets a warning. Text without a link is never checked.
- **The agent.** archeture starts Claude Code or Codex for each chat, connected to its own MCP server. It cannot run commands or edit files. The agent learns about the code from the graph tools, can search the web for public facts such as standards and vendors, and follows a writing guide based on Simplified Technical English. Set it in `.archeture/config.toml` with `agent = "claude"` or `agent = "codex"`; `web = false` keeps it off the web.
- **Your own kinds of document.** File › Save as template makes a kind from a document's outline, and New document › Custom document starts one from scratch. File › Document kinds edits them: name, sections, block types and agent instructions. Click a document's icon to give it its own icon and color. Kinds and looks are saved in `docs.db`, so the team gets them.
- **Your own agent can read the docs.** Run `claude mcp add archeture -- archeture -C /path/to/project mcp`. Its `doc_graph` tool gives all documents as a compact graph, about a third of the size of the text.
- **Where the docs live.** `.archeture/docs.db` is one SQLite file with every document of the project. Commit it with your code. The code graph is rebuilt from the code and stays on your computer. Comments, chat transcripts and the recent-projects list stay on your computer.

# Commands

| Command | What it does |
| --- | --- |
| `archeture` or `archeture open` | Opens the app in the browser, on `127.0.0.1` |
| `archeture init [--kind K]` | Indexes the code and creates the first document (`sad` by default) |
| `archeture new <kind> [--title T]` | Adds a document |
| `archeture list` | Lists the documents |
| `archeture validate` | Finds text whose code changed, empty required sections and broken diagrams. Exits with 1 when it finds issues |
| `archeture export --md \| --html \| --pdf` | Writes the document |
| `archeture ask "<message>"` | One agent run without the app |
| `archeture mcp` | The MCP server, for an agent CLI |

Use `-C DIR` to run in another folder, and `--doc ID` to name the document in a project with several.

# Known limits

- The class diagram shows methods only: the graph has no fields. It finds base types from the declaration line in Java, Kotlin, C#, TypeScript and Python, not from Rust `impl` blocks.
- The DFD and STRIDE tables guess component types from folder names; the agent or you correct them.
- A function counts as tested only when a test calls it directly.
- The Codex adapter has no test against a real Codex install.

# Stack

- <a href="https://www.rust-lang.org">Rust</a>, one binary, with <a href="https://crates.io/crates/graphify-extract">graphify-rs</a> for the code graph
- <a href="https://preactjs.com">Preact</a> with the React API, <a href="https://tailwindcss.com">Tailwind CSS</a> and <a href="https://ui.shadcn.com">shadcn/ui</a> on <a href="https://base-ui.com">Base UI</a>
- <a href="https://www.blocknotejs.org">BlockNote</a> for the editor, <a href="https://mermaid.js.org">Mermaid</a> for diagrams and <a href="https://shiki.style">Shiki</a> for code

# Thanks

The app is built with [BlockNote](https://www.blocknotejs.org) (MPL-2.0), [Mermaid.js](https://mermaid.js.org) (MIT) and [shadcn/ui](https://ui.shadcn.com) (MIT), with icons from [Lucide](https://lucide.dev) (ISC). The term definitions come from [SEVOCAB](https://pascal.computer.org). Copyright © 2026, IEEE. Used by permission. Copyright © 2026, ISO/IEC.

# Join in

<p><a href="https://github.com/splitscale/archeture"><img src="./docs/readme/icon-star.svg" width="12" height="12"/> Star the repo</a> · <a href="https://github.com/splitscale/archeture/issues"><img src="./docs/readme/icon-sparkles.svg" width="12" height="12"/> Issues and ideas</a> · <a href="https://github.com/splitscale/archeture/releases"><img src="./docs/readme/icon-rocket.svg" width="12" height="12"/> Releases</a> · <a href="CONTRIBUTING.md"><img src="./docs/readme/icon-code.svg" width="12" height="12"/> Contribute</a> · <a href="LICENSE"><img src="./docs/readme/icon-scale.svg" width="12" height="12"/> MIT License</a></p>
