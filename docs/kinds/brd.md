# Business Requirements Document (BRD)

Status: available. ISO/IEC/IEEE 29148:2018 names this document the Business Requirements Specification (BRS). People in industry, and the IIBA BABOK Guide, call it the Business Requirements Document (BRD). archeture uses the common name.

## Purpose

The BRD states why the organization needs the system and what the business needs from it. It records the business purpose, the scope, the stakeholders and their needs, the goals, the business processes, the business requirements, the rules, the constraints and the transition. It does not specify the software. The SRS refines business requirements into software requirements.

It comes after the Project Charter ([charter.md](charter.md)) and before the StRD ([strd.md](strd.md)) and the SRS ([srs.md](srs.md)).

## Conforms to

- ISO/IEC/IEEE 29148:2018, Systems and software engineering, Life cycle processes, Requirements engineering. §8.2 describes the BRS and gives an example outline. §9.3 gives the content of each item. The outline below follows the items of §9.3.
- IIBA, A Guide to the Business Analysis Body of Knowledge (BABOK Guide) v3. It names four requirement types: business, stakeholder, solution and transition. The BRD holds the business requirements (§3.2, §4.2), the stakeholder needs (§2) and the transition requirements (§5.3). The solution requirements go in the SRS.

## Related documents in 29148

| Document | Clause | Scope | archeture kind |
| --- | --- | --- | --- |
| Business Requirements Specification (BRS) | §8.2, §9.3 | The organization: why it needs the system | This kind, as the BRD |
| Stakeholder Requirements Specification (StRS) | §8.3, §9.4 | The users and other stakeholders: what they need from the system | [strd.md](strd.md), as the StRD |
| System Requirements Specification (SyRS) | §8.4, §9.5 | The whole system, with hardware and people | Not a kind. archeture documents software |
| Software Requirements Specification (SRS) | §8.5, §9.6 | The software | [srs.md](srs.md), planned |

29148 also replaced IEEE 1362 (Concept of Operations). Its Annex A and Annex B hold that content now; the BRD §5 carries the high-level part.

## Outline

| § | Section | Source of the item | Render types | IDs |
| --- | --- | --- | --- | --- |
| | Metadata | 29148 §9.2 identification | keyvalue | |
| 1 | Introduction | | (heading) | |
| 1.1 | Business purpose | 29148 §9.3.2 | prose | |
| 1.2 | Business scope | 29148 §9.3.3 | table: in or out | S-01 |
| 1.3 | Business overview | 29148 §9.3.4 | prose | |
| 1.4 | Definitions, acronyms and abbreviations | 29148 §9.2 | table | |
| 1.5 | References | 29148 §9.2 | table | |
| 2 | Major stakeholders and their needs | 29148 §9.3.5, BABOK stakeholder requirements | table | SH-01 |
| 3 | Business management requirements | | (heading) | |
| 3.1 | Business environment | 29148 §9.3.6 | prose | |
| 3.2 | Mission, goals and objectives | 29148 §9.3.7, BABOK business requirements | table | BG-01 |
| 3.3 | Business model | 29148 §9.3.8 | prose | |
| 3.4 | Information environment | 29148 §9.3.9 | table | IS-01 |
| 4 | Business operational requirements | | (heading) | |
| 4.1 | Business processes | 29148 §9.3.10 | diagram, deflist | |
| 4.2 | Business requirements | BABOK business requirements | table | BR-001 |
| 4.3 | Business operational policies and rules | 29148 §9.3.11 | table | RU-01 |
| 4.4 | Business operational constraints | 29148 §9.3.12 | table | OC-01 |
| 4.5 | Business operational modes | 29148 §9.3.13 | table | OM-01 |
| 4.6 | Business operational quality | 29148 §9.3.14 | table | OQ-01 |
| 4.7 | Business structure | 29148 §9.3.15 | prose | |
| 5 | Operational concept | | (heading) | |
| 5.1 | High-level operational concept | 29148 §9.3.16 | prose | |
| 5.2 | High-level operational scenarios | 29148 §9.3.17 | table | SC-01 |
| 5.3 | Transition requirements | 29148 §9.3.18 (other life-cycle concepts), BABOK transition requirements | table | TR-01 |
| 6 | Project constraints | 29148 §9.3.19 | table | PC-01 |
| 7 | Approval | BABOK requirements approval | keyvalue | |

## Business requirement fields (§4.2)

| Field | Purpose |
| --- | --- |
| ID | BR-001 and on |
| Requirement | One sentence that starts with "The business shall" and states a need, not a solution |
| Rationale | The business reason |
| Stakeholder | The stakeholder from §2 who owns it (SH-01) |
| Goal | The goal from §3.2 that it serves (BG-01) |
| Priority | Must, Should, Could or Won't (MoSCoW, as BABOK lists it) |
| Refined by | The SRS requirement IDs that refine it, after an SRS exists |

## Trace from the charter

| Charter | BRD |
| --- | --- |
| 1 Problem | 1.1 Business purpose |
| 5 Scope | 1.2 Business scope |
| 2 Stakeholders | 2 Major stakeholders and their needs |
| 3 Goals | 3.2 Mission, goals and objectives |
| 9 Constraints | 4.4 Business operational constraints, 6 Project constraints |

The Charter column of §1.2, §2 and §3.2 keeps the charter ID of each row.

## Validate rules

- The scope has at least one Out item (error).
- Each goal in §3.2 has a measure (warning).
- Each business requirement names a stakeholder (error), a goal (warning) and a MoSCoW priority (warning).
- The stakeholders and goals that a requirement names exist (error).
- Each goal has at least one business requirement (warning).
- Each ID is used once (error).

## What the agent uses

The project charter first, then the README. The code graph gives only the information environment (§3.4) and the system boundary (§5.1). The agent asks short questions about what the sources do not say, and never invents a number, a date, a name, a law or a rule.

## Later

- generate_table brd_trace: business requirements against SRS requirements, after the SRS kind ships.
- Validate "Refined by" against the SRS of the project.
