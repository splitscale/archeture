# Stakeholder Requirements Document (StRD)

Status: available. ISO/IEC/IEEE 29148:2018 names this document the Stakeholder Requirements Specification (StRS). archeture calls it the StRD, next to the BRD.

## Purpose

The StRD states what each stakeholder needs from the system and how they will use it. It sits between the BRD (why the business needs the system) and the SRS (what the software shall do). It does not specify the software.

## Conforms to

- ISO/IEC/IEEE 29148:2018. §8.3 describes the StRS, §9.4 gives the content of each item. The outline below follows the items of §9.4. The item numbers come from the standard's table of contents and are not checked against the full text.
- IIBA BABOK Guide v3: stakeholder requirements, one of its four requirement types.

## Stakeholders are the user's choice

The agent does not ask how many stakeholders there are. It takes §2 as the user wrote it, or the stakeholders of the BRD or the charter when §2 is empty. It adds, merges or removes a stakeholder group only when the user asks. Validate does not check the count.

## Outline

| § | Section | 29148 item | Render types | IDs |
| --- | --- | --- | --- | --- |
| | Metadata | §9.2 identification | keyvalue | |
| 1.1 | Stakeholder purpose | §9.4.2 | prose | |
| 1.2 | Stakeholder scope | §9.4.3 | table: in or out | S-01 |
| 1.3 | Overview | §9.4.4 | prose | |
| 1.4 | Definitions, acronyms and abbreviations | §9.2 | table | |
| 1.5 | References | §9.2 | table | |
| 2 | Stakeholders | §9.4.5 | table, written by the user | SH-01 |
| 3.1 | Business environment | §9.4.6 | prose | |
| 3.2 | Mission, goals and objectives | §9.4.7 | table, with the BRD goal | OG-01 |
| 4.1 | System processes | §9.4.10 | diagram, deflist | |
| 4.2 | System operational policies and rules | §9.4.11 | table | RU-01 |
| 4.3 | System operational constraints | §9.4.12 | table | OC-01 |
| 4.4 | System operational modes and states | §9.4.13 | table | OM-01 |
| 4.5 | System operational quality | §9.4.14 | table | OQ-01 |
| 5 | User requirements | §9.4.16 | table | UR-001 |
| 6.1 | Operational concept | §9.4.17 | prose | |
| 6.2 | Operational scenarios | §9.4.18 | table | SC-01 |
| 6.3 | Other life-cycle concepts | §9.4.19: acquisition, deployment, support, retirement | table | LC-01 |
| 7 | Project constraints | §9.4.20 | table | PC-01 |
| 8 | Approval | | table, one row for each stakeholder | |

The business model and business structure items of §9.4 are left out: the BRD holds them, and §3 refers to it.

## User requirement fields (§5)

| Field | Purpose |
| --- | --- |
| ID | UR-001 and on |
| Requirement | One sentence in the stakeholder's terms: "The <stakeholder> shall be able to …" |
| Stakeholder | One stakeholder from §2 (SH-01) |
| Priority | Must, Should, Could or Won't |
| Source | The BRD requirement (BR-001), a goal, or the meeting where it was said |
| Refined by | The SRS requirement IDs, after an SRS exists |

## Validate rules

- Each user requirement names a stakeholder (error) that exists in §2 (error), and has a MoSCoW priority (warning).
- Each ID is used once (error).
