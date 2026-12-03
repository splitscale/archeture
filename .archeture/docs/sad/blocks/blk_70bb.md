+++
id = "blk_70bb"
section = "s6"
render_as = "adr"
cites = []
origin = "agent"
rev = 3
+++

### ADR-001: One binary with a local web app

**Status:** accepted

**Context:** archeture needs a document editor, a code index, a diagram renderer, a PDF engine and an MCP server. Users install it on Linux and Windows.

**Decision:** Build one Rust binary. It embeds the built UI with include_dir, serves it on 127.0.0.1, and links graphify-rs, merman and Typst as libraries.

**Rationale:** The README states that the only other program that archeture needs is an agent CLI. A browser UI gives a full editor without a desktop toolkit. The rfd folder dialog uses the desktop portal, so the binary does not link GTK. The code does not record other options that the authors compared.

**Consequences:** Install is one file. The HTTP server is open to other local programs, so it needs the token and Host checks in ADR-004. The binary contains the UI and the Typst fonts. Its size is not recorded in this document.
