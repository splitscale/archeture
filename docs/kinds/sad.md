# Software Architecture Document (SAD)

Status: shipped. This file records the profile that `src/doc.rs` and `src/main.rs` contain. If the code and this file differ, the code is correct and this file is out of date.

## Purpose

The SAD describes the architecture of the system. It names the stakeholders and their concerns, gives one view for each viewpoint, records the architecture decisions and gives a threat model.

## Conforms to

- ISO/IEC/IEEE 42010:2022, architecture description
- IEEE 1016-2009, design viewpoints for the §4 views
- STRIDE per element for the §7 threat model

## Outline

A section is required when it has at least one block. A heading with no block is not required.

| § | Section | Required | Render types | Source |
| --- | --- | --- | --- | --- |
| | Metadata | Yes | keyvalue | init |
| 1 | Introduction | No | (heading) | |
| 1.1 | Purpose | Yes | prose | agent |
| 1.2 | Scope | Yes | prose | agent |
| 1.3 | Definitions, acronyms and abbreviations | Yes | table | agent, define_term |
| 1.4 | References | Yes | prose | agent |
| 2 | Stakeholders and concerns | Yes | table | agent |
| 3 | Architecture viewpoints | Yes | table | init (VIEWPOINTS) |
| 4 | Architecture views | No | (heading) | |
| 4.1 | Context view | Yes | diagram, deflist | generate_diagram context |
| 4.2 | Composition view | Yes | diagram, deflist | generate_diagram component |
| 4.3 | Logical view | Yes | diagram, deflist | generate_diagram class |
| 4.4 | Dependency view | Yes | diagram, deflist | generate_diagram dependency |
| 4.5 | Information view | Yes | diagram, deflist | agent |
| 4.6 | Interface view | Yes | table, code | generate_table interfaces |
| 4.7 | Interaction view | Yes | sequence, deflist | generate_diagram sequence |
| 4.8 | State dynamics view | Yes | diagram, deflist | agent |
| 4.9 | Resource view | Yes | diagram, deflist | agent |
| 5 | Correspondences between views | Yes | matrix | agent |
| 6 | Architecture decisions and rationale | Yes | adr | agent |
| 7 | Threat model | No | (heading) | |
| 7.1 | Assets and trust boundaries | Yes | diagram, deflist, table | generate_diagram dfd, generate_table assets |
| 7.2 | STRIDE analysis | Yes | matrix | generate_table stride |
| 7.3 | Threats and mitigations | Yes | table | agent |
| 8 | Known issues and risks | Yes | rows | agent |
| A | Appendix: traceability to requirements | Yes | table | generate_table traceability |

The deflist block below each diagram is the discussion of that diagram. The agent writes it.

## §3 viewpoints (init content)

`archeture init` writes this table into §3:

| Viewpoint | Concerns framed | Model kinds | View |
| --- | --- | --- | --- |
| Context | System boundary, actors, external services | Context diagram | 4.1 Context view |
| Composition | Parts of the system and what each part does | Component diagram | 4.2 Composition view |
| Logical | Classes, interfaces and their relations | UML class diagram | 4.3 Logical view |
| Dependency | Module and package dependencies | Dependency graph | 4.4 Dependency view |
| Information | Data entities, stores and data flow | Entity-relationship diagram | 4.5 Information view |
| Interface | Public APIs and their contracts | Interface table, code | 4.6 Interface view |
| Interaction | Runtime calls and messages between parts | Sequence diagram | 4.7 Interaction view |
| State dynamics | States and transitions of key entities | State machine diagram | 4.8 State dynamics view |
| Resource | Runtime resources, deployment and limits | Deployment diagram | 4.9 Resource view |

## Metadata

`archeture init` reads `Cargo.toml`, `package.json` or the git remote, in that order.

| Key | Value |
| --- | --- |
| Project | Package name, or the repository name, or the folder name |
| System | Same as Project |
| Version | Package version, or 0.1.0 |
| Status | Draft |
| Conforms to | ISO/IEC/IEEE 42010:2022, IEEE 1016-2009 viewpoints, STRIDE |
| Repository | Git remote URL |

## Validate rules

- Each §4.x view has a row in §3 that names it as "<num> <title>".
- A required section has at least one block with content.
- Each cite in a block is a node in the code graph.
- Each diagram and sequence block renders as Mermaid.
- Each diagram and sequence block has a discussion block below it with content.

## Generators

| Tool | Kinds |
| --- | --- |
| generate_diagram | context, component, dependency, class, sequence, dfd |
| generate_table | module, interfaces, stride, assets, traceability |

## What the code graph supplies

The graph supplies the parts of the system, their dependencies, classes and methods, public interfaces, call sequences and a data flow sorted by folder name. It does not supply stakeholders, concerns, decisions and their reasons, deployment, or the states of an entity. The agent or the user writes these. The README lists the known limits of the graph.
