# Business Requirements Specification (BRS)

Status: later. People in industry often call this document a Business Requirements Document (BRD). ISO/IEC/IEEE 29148:2018 names it the Business Requirements Specification (BRS). This kind uses the standard name.

## Purpose

The BRS states why the organization needs the system. It records the business purpose, the business scope, the stakeholders, the business processes and the constraints. It does not specify the software. The SRS refines business requirements into software requirements.

## Conforms to

- ISO/IEC/IEEE 29148:2018, Systems and software engineering, Life cycle processes, Requirements engineering. §8.2 describes the BRS and gives an example outline. §9.3 gives the content of each BRS item.

The item names in the outline below come from the §9.3 table of contents of the standard. The grouping into numbered chapters is recalled from memory of the §8.2.2 example outline. Verify the grouping against the standard before a release.

## Related documents in 29148

29148:2018 defines four requirements documents. They form a chain from business need to software:

| Document | Clause | Scope | archeture kind |
| --- | --- | --- | --- |
| Business Requirements Specification (BRS) | §8.2, §9.3 | The organization: why it needs the system | This kind |
| Stakeholder Requirements Specification (StRS) | §8.3, §9.4 | The users and other stakeholders: what they need from the system | Not a separate kind. Its user requirements go in BRS §2 and SRS §1.5 |
| System Requirements Specification (SyRS) | §8.4, §9.5 | The whole system, with hardware and people | Not a kind. archeture documents software |
| Software Requirements Specification (SRS) | §8.5, §9.6 | The software | [srs.md](srs.md) |

29148 also replaced IEEE 1362 (Concept of Operations). Its Annex A (system operational concept) and Annex B (concept of operations) hold that content now.

## Outline

| § | Section | 29148 item | Required | Render types | Source |
| --- | --- | --- | --- | --- | --- |
| | Metadata | §9.2 identification, front matter | Yes | keyvalue | init |
| 1 | Introduction | | No | (heading) | |
| 1.1 | Business purpose | §9.3.2 | Yes | prose | you |
| 1.2 | Business scope | §9.3.3 | Yes | prose | you, agent from the README |
| 1.3 | Business overview | §9.3.4 | Yes | prose, diagram | you |
| 1.4 | Definitions, acronyms and abbreviations | §9.2 | Yes | table | agent, define_term |
| 1.5 | References | §9.2 | Yes | prose | agent |
| 2 | Major stakeholders | §9.3.5 | Yes | table | you |
| 3 | Business management requirements | | No | (heading) | |
| 3.1 | Business environment | §9.3.6 | Yes | prose | you |
| 3.2 | Mission, goals and objectives | §9.3.7 | Yes | table | you |
| 3.3 | Business model | §9.3.8 | Yes | prose, diagram | you |
| 3.4 | Information environment | §9.3.9 | Yes | prose | you, agent from the graph (external systems) |
| 4 | Business operational requirements | | No | (heading) | |
| 4.1 | Business processes | §9.3.10 | Yes | diagram, deflist | you |
| 4.2 | Business operational policies and rules | §9.3.11 | Yes | table | you |
| 4.3 | Business operational constraints | §9.3.12 | Yes | rows | you |
| 4.4 | Business operational modes | §9.3.13 | No | table | you |
| 4.5 | Business operational quality | §9.3.14 | Yes | table | you |
| 4.6 | Business structure | §9.3.15 | No | diagram, deflist | you |
| 5 | Operational concept | | No | (heading) | |
| 5.1 | High-level operational concept | §9.3.16 | Yes | prose, diagram | you, agent from the SAD context view |
| 5.2 | High-level operational scenarios | §9.3.17 | Yes | sequence, deflist | you |
| 5.3 | Other high-level life-cycle concepts | §9.3.18 | No | prose | you |
| 6 | Project constraints | §9.3.19 | Yes | rows | you |
| A | Appendix: traceability to software requirements | | Yes | matrix | generate_table brs_trace (planned) |

## Business requirement fields

Each requirement in §3, §4 and §6 is a row with these fields:

| Field | Purpose |
| --- | --- |
| ID | A unique ID, for example BR-001 |
| Requirement | One sentence. Business requirements use shall when they bind the project |
| Rationale | The business reason |
| Stakeholder | The stakeholder from §2 who owns the requirement |
| Priority | For example: essential, conditional, optional |
| Refined by | The SRS requirement IDs that refine it. The appendix collects these |

## Metadata

| Key | Value |
| --- | --- |
| Project, System, Version, Repository | As in the SAD |
| Status | Draft |
| Conforms to | ISO/IEC/IEEE 29148:2018 §8.2, §9.3 |

## Validate rules

- Each requirement has a unique ID and a stakeholder from §2.
- Each goal in §3.2 has at least one requirement.
- After an SRS exists in the project, each business requirement has at least one SRS requirement in "Refined by", or the appendix marks it "not refined".
- The common rules: required sections have content, cites are in the graph, diagrams render.

## Generators

| Tool | Kind | Status |
| --- | --- | --- |
| generate_diagram | context | Exists. A start for §5.1 |
| generate_table | brs_trace | Planned: business requirements against SRS requirements |

## What the code graph supplies

Almost nothing. The graph shows the external systems (§3.4) and the system boundary (§5.1). It does not show the business purpose, the stakeholders, the goals or the processes. Most sections are "you" sections. The agent asks short questions, as in the First run design, and drafts the prose from the answers. The README and an existing SAD are the other sources the agent can read.

A BRS is still useful in archeture because it is the top of the traceability chain: business requirement, SRS requirement, test case.
