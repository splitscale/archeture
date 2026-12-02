# Software Requirements Specification (SRS)

Status: later. The code shows what the system does, not what it is meant to do. An SRS from archeture is a draft of recovered requirements that a person corrects.

## Purpose

The SRS states the requirements of the software: its functions, its quality attributes, its interfaces and its constraints. Each requirement can be verified.

## Conforms to

- ISO/IEC/IEEE 29148:2018, Systems and software engineering, Life cycle processes, Requirements engineering. §8.5 describes the SRS and gives an example outline. §9.6 gives the content of each SRS item. It replaced IEEE 830-1998.

The item names in the outline below come from the §9.6 table of contents of the standard. The order of the numbered chapters is recalled from memory of the §8.5.2 example outline. Verify it against the standard before a release.

The SRS is the software end of the 29148 chain. A BRS ([brs.md](brs.md)) states the business need above it, and the Test Specification ([test-spec.md](test-spec.md)) verifies it below.

## Outline

| § | Section | 29148 item | Required | Render types | Source |
| --- | --- | --- | --- | --- | --- |
| | Metadata | §9.2 identification, front matter | Yes | keyvalue | init |
| 1 | Introduction | | No | (heading) | |
| 1.1 | Purpose | §9.6.2 | Yes | prose | agent |
| 1.2 | Scope | §9.6.3 | Yes | prose | agent |
| 1.3 | Product perspective | §9.6.4 | Yes | diagram, deflist | generate_diagram context |
| 1.4 | Product functions | §9.6.5 | Yes | table | generate_table module |
| 1.5 | User characteristics | §9.6.6 | Yes | table | you |
| 1.6 | Limitations | §9.6.7 | Yes | rows | agent, you |
| 1.7 | Assumptions and dependencies | §9.6.8 | Yes | rows | agent from the graph (external dependencies) |
| 1.8 | Apportioning of requirements | §9.6.9 | No | table | you |
| 1.9 | Definitions, acronyms and abbreviations | §9.2 | Yes | table | agent, define_term |
| 2 | References | §9.2 | Yes | prose | agent |
| 3 | Specified requirements | §9.6.10 | No | (heading) | |
| 3.1 | External interfaces | §9.6.11 | Yes | table, code | generate_table interfaces |
| 3.2 | Functions | §9.6.12 | Yes | table | agent proposes, you confirm |
| 3.3 | Usability requirements | §9.6.13 | Yes | table | you |
| 3.4 | Performance requirements | §9.6.14 | Yes | table | you |
| 3.5 | Logical database requirements | §9.6.15 | No | diagram, deflist | generate_diagram class (entities) |
| 3.6 | Design constraints | §9.6.16 | Yes | table | agent, you |
| 3.7 | Standards compliance | §9.6.17 | No | table | you |
| 3.8 | Software system attributes | §9.6.18 | Yes | table | you |
| 4 | Verification | §9.6.19 | Yes | matrix | generate_table verification (planned) |
| A | Appendix: supporting information | §9.6.20 | No | prose | agent |
| B | Appendix: traceability to business requirements | | No | matrix | generate_table brs_trace (planned), when a BRS exists |

## Requirement fields (§3)

| Field | Purpose |
| --- | --- |
| ID | A unique ID, for example REQ-FUN-001 |
| Requirement | One sentence with shall |
| Rationale | Why the requirement exists, if the source shows it |
| Source | The stakeholder, the document or the code that gives the requirement |
| Refines | The BRS requirement ID, when a BRS exists |
| Priority | For example: essential, conditional, optional |
| Verification method | Inspection, analysis, demonstration or test |

## Metadata

| Key | Value |
| --- | --- |
| Project, System, Version, Repository | As in the SAD |
| Status | Draft |
| Conforms to | ISO/IEC/IEEE 29148:2018 |

## Validate rules

- Each §3 requirement has a unique ID.
- Each requirement uses shall. The verbal forms follow the writing guide.
- Each requirement has a verification method.
- Each requirement with the method "test" has a row in §4. After the Test Specification exists, the row names a case ID.
- When the project has a BRS, each §3 requirement names the business requirement it refines, or is marked "derived".
- The common rules: required sections have content, cites are in the graph, diagrams render.

## Generators

| Tool | Kind | Status |
| --- | --- | --- |
| generate_diagram | context | Exists |
| generate_table | module | Exists |
| generate_table | interfaces | Exists |
| generate_table | verification | Planned: requirements against Test Specification cases |
| generate_table | brs_trace | Planned: SRS requirements against BRS requirements |

## What the code graph supplies

The graph supplies the system boundary, the modules, the public interfaces and the external dependencies. The agent can propose functional requirements from these. The graph does not supply intent, priorities, performance targets, usability needs or user characteristics. A person writes or confirms each requirement.
