+++
id = "blk_f129"
section = "s6"
render_as = "adr"
cites = ["src_app_rs_handle"]
origin = "agent"
rev = 2
checked = "cd145b07b05535d8 4ecbba7e b57e18f8 effc7978 c96a85a8 e455263a 4e355cb7 94de39d2 33305c3e 8364b967 853e0d96 2101a7da 0e23a32a 4571e08e 8fdd16c5"

[prints]
src_app_rs_handle = "356d00e1f57d54c1 handle() src/app.rs"
+++

### ADR-004: Token and Host check on the local HTTP server

**Status:** accepted

**Context:** The HTTP server on 127.0.0.1 can start agent runs and write files. Web pages in the same browser and DNS rebinding attacks can send requests to a local port.

**Decision:** At start, generate a 256-bit token and print it in the address. Each `/api` request shall carry the token in a header or the query. The Host header shall name 127.0.0.1 or localhost with the server port. The UI files have a strict Content-Security-Policy.

**Rationale:** The comment in `app.rs` gives the reasons. Other pages cannot read the token. A custom header needs a CORS preflight that the server never grants. DNS rebinding fails the Host check.

**Consequences:** The user shall open the printed address. Other programs of the same user can read the token from the terminal or the process list, so the server does not protect against them.
