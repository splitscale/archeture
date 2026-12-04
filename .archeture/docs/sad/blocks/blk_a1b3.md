+++
id = "blk_a1b3"
section = "s4.4"
render_as = "deflist"
cites = []
origin = "user"
rev = 3
+++

The dependency graph shows which modules depend on the external Rust libraries in `Cargo.toml`. All libraries link into the one binary, so the binary has no runtime dependency other than an agent CLI.

main
: The main module defines the CLI and dispatches each command to a module. It depends on clap for argument parsing and on app for the open command.

app
: The app module depends on notify to watch the document files and on rfd for the native folder dialog. rfd uses the desktop portal over D-Bus, so the binary does not link GTK. The app module also embeds the built UI with include_dir.

doc
: The doc module stores block front matter and `config.toml` as TOML. It calls the graph module to check the Mermaid of each diagram during validate.

render
: The render module depends on comrak for Markdown to HTML and on Typst for PDF. It calls the graph module to render diagrams to SVG for the PDF.

graph
: The graph module depends on graphify-rsv to index the code and on merman to render and check Mermaid. Both run inside the binary.

clap
: clap parses the command line and generates the help text.

notify
: notify reports file changes in `.archeture/` and the comments folder. The app module turns them into block, outline and comments events.

rfd
: rfd shows the desktop folder dialog for the start screen. A browser page cannot do this, because browser folder pickers do not give the folder path.

toml
: toml reads and writes block front matter, `config.toml` and `Cargo.toml` metadata.

comrak
: comrak converts Markdown to HTML with tables, task lists and description lists. The render module turns its raw HTML option off.

Typst
: Typst (typst-as-lib and typst-pdf) composes the PDF export with embedded fonts.

graphify-rs
: graphify-rs (graphify-detect, graphify-extract, graphify-build and graphify-export) parses the code files into an abstract syntax tree (AST) graph. The indexing uses no language model.

merman
: merman renders Mermaid to SVG in Rust. archeture uses it to refuse Mermaid that does not render before it stores a diagram.
