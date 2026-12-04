# Document kinds

A document kind is a data profile that tells archeture how to build one type of software life cycle document. The profiles are TOML files in `src/kinds/`. archeture has two kinds, the Software Architecture Document (SAD) and the Test Specification. This folder also records the profiles of the kinds that come next.

## Parts of a kind

Each kind has these parts:

| Part | What it holds | Where it is |
| --- | --- | --- |
| Outline | The numbered sections, whether each section is required, and the render types of its first blocks | `sections` in the kind file |
| Init content | Blocks that `archeture init` fills, for example the metadata table | `init` in the kind file, and `metadata()` in `src/main.rs` |
| Conforms to | The standards that the document follows. It goes in the metadata block. | `standard` in the kind file |
| Agent instructions | The part of the system prompt that names the document and its rules | `prompt` in the kind file, before `RULES` in `src/agent.rs` |
| Validate rules | Checks that `archeture validate` runs on the document | `Doc::validate` in `src/doc.rs` |
| Generators | The `generate_diagram` and `generate_table` kinds that fill blocks from the code graph | `src/mcp.rs`, `src/graph.rs` |
| Export name | The file name of an export | `export_to()` in `src/main.rs` (`<id>.<ext>`) |

The render types of a block are the values of `RENDER_TYPES` in `src/doc.rs`: prose, table, diagram, sequence, code, adr, rows, cards, matrix, deflist and keyvalue. A kind uses only these types.

Some parts do not change from kind to kind: the block store, the editor, comments, the chat, the writing guide and the export engines.

## Kinds

| Kind | File | Status | Conforms to |
| --- | --- | --- | --- |
| Project Charter | [charter.md](charter.md) | Available | Informative: PMBOK Guide project charter, PRINCE2 project brief |
| Business Requirements Document (BRD), the BRS of 29148 | [brd.md](brd.md) | Available | ISO/IEC/IEEE 29148:2018 §8.2, §9.3, IIBA BABOK Guide v3 requirement types |
| Stakeholder Requirements Document (StRD), the StRS of 29148 | [strd.md](strd.md) | Available | ISO/IEC/IEEE 29148:2018 §8.3, §9.4, IIBA BABOK Guide v3 stakeholder requirements |
| Software Requirements Specification (SRS) | [srs.md](srs.md) | Available | ISO/IEC/IEEE 29148:2018 §8.5, §9.6 (replaced IEEE 830-1998) |
| Software Architecture Document (SAD) | [sad.md](sad.md) | Shipped | ISO/IEC/IEEE 42010:2022, IEEE 1016-2009 viewpoints, STRIDE |
| Software Design Document (SDD), the Software Design Description of IEEE 1016 | [sdd.md](sdd.md) | Available | IEEE 1016-2009 |
| Interface Specification | [interface-spec.md](interface-spec.md) | Available | ISO/IEC/IEEE 29148:2018 interface requirements, IEEE 1016-2009 interface viewpoint |
| Test Specification | [test-spec.md](test-spec.md) | Available | ISO/IEC/IEEE 29119-3:2021 |

The order is the order of the software life cycle, the same order the app lists document kinds and documents in: the project is agreed, the business and its people say what they need, the software is specified, designed and tested. The code graph gives strong facts for the later kinds (architecture, design, interfaces, tests) and weak facts for requirements, because code shows what the system does and not what it is meant to do.

The Test Plan is not a separate kind. A test plan holds mostly people, schedule and risk, and the graph gives little for these. The test approach and the completion criteria go in §3 of the Test Specification.

## Sources for requirements documents

The SRS and the BRD use ISO/IEC/IEEE 29148:2018. It defines four requirements documents: BRS, StRS, SyRS and SRS. archeture makes the BRS and the StRS, as the BRD and the StRD, and the SRS. The SyRS covers hardware and people, which archeture does not document.

29148 replaced IEEE 830-1998 (SRS) and IEEE 1362-1998 (Concept of Operations). "BRD" is the common industry name, used for example by the IIBA BABOK Guide, so the kind uses it. Its outline follows 29148 §9.3. BABOK is not an IEEE or ISO standard; from it the BRD takes the requirement types that 29148 does not name: stakeholder needs and transition requirements.

The traceability chain across kinds is: charter goal, BRD requirement, StRD user requirement, SRS requirement, Test Specification case, code.

## Sources for test documentation

The Test Specification uses these sources, in this order of authority:

1. ISO/IEC/IEEE 29119-3:2021, Software testing, Part 3: Test documentation. This is the normative standard with the templates. Annex A gives the contents of each document.
2. SWEBOK Guide V4.0, Chapter 5 Software Testing, §5.1.4 Test Documentation. This is the IEEE Computer Society summary of 29119-3. It is free and it can be cited.
3. IEEE 829-2008, Standard for Software and System Test Documentation. 29119 superseded it. Use it only as a free outline of the structure.

Tutorial sites such as GeeksforGeeks and Tutorialspoint do not follow these standards. Do not use them as a source for a kind.

## Storage of several documents

One project can hold any number of documents, and several of them can be of the same kind, for example one SAD for the core and one for the web app. Each document has a title that the user chooses and can rename at any time. The folder name is a slug of the title at creation, for example `.archeture/docs/web-app-architecture/`. A rename changes the title only, so links and cites into the folder stay valid.

The layout is `.archeture/docs/<id>/doc.json` with `blocks/` beside it. `doc.json` records the kind and the title. `Doc::open` moves the current single `.archeture/doc.json` to `.archeture/docs/sad/`. An export writes `<id>.<ext>`.

Two documents in one project cannot have the same title. A link from one document to another (for example from a Test Specification to a SAD) names the target by its id, not by its kind.
