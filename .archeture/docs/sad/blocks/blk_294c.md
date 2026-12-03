+++
id = "blk_294c"
section = "s6"
render_as = "adr"
cites = []
origin = "agent"
rev = 1
+++

### ADR-005: Comments and chats stay out of the repository

**Status:** accepted

**Context:** Comment threads, chat transcripts, the current selection and the recent-projects list belong to one user. The document belongs to the project.

**Decision:** Store the user data in `<app data>/archeture/<folder>-<FNV-1a hash of the project path>/`, outside the project folder.

**Rationale:** The README states that these files never go into the repository. The hash of the path gives each project its own folder.

**Consequences:** Comments do not move with the repository to another computer or another user. If the user moves the project folder, the app finds no comments for it.
