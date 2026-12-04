# Interface Specification

Status: available.

## Purpose

The Interface Specification gives the contract of each public interface of the system: its operations, inputs, outputs, errors and limits. Callers and testers use it.

## Conforms to

There is no single IEEE or ISO template for an interface specification. This kind uses:

- ISO/IEC/IEEE 29148:2018, the interface requirements in the SRS outline (verify against the standard)
- IEEE 1016-2009, the interface viewpoint (verify against the standard)

## Outline

| § | Section | Required | Render types | Source |
| --- | --- | --- | --- | --- |
| | Metadata | Yes | keyvalue | init |
| 1 | Introduction | No | (heading) | |
| 1.1 | Purpose | Yes | prose | agent |
| 1.2 | Scope | Yes | prose | agent |
| 1.3 | Definitions, acronyms and abbreviations | Yes | table | agent, define_term |
| 1.4 | References | Yes | prose | agent |
| 2 | Interface overview | Yes | diagram, deflist | generate_diagram context |
| 3 | Interface inventory | Yes | table | generate_table interfaces |
| 4 | Interfaces | No | (heading) | |
| 4.n | One subsection for each interface | Yes | deflist, code, table | agent, generate_table operations (planned) |
| 5 | Data types | Yes | table | generate_table types (planned) |
| 6 | Errors | Yes | table | agent |
| 7 | Versioning and compatibility | Yes | prose | agent |
| A | Appendix: interface usage | Yes | table | generate_table callers (planned) |

Each §4.n subsection holds the operations of one interface. For each operation it gives the signature (code), the parameters and the return value (table), the errors, and the preconditions and postconditions (deflist).

## Metadata

| Key | Value |
| --- | --- |
| Project, System, Version, Repository | As in the SAD |
| Status | Draft |
| Conforms to | ISO/IEC/IEEE 29148:2018 interface requirements, IEEE 1016-2009 interface viewpoint |
| Interface style | For example: Rust library API, HTTP JSON API, MCP over stdio |

## Validate rules

- Each interface in §3 has a §4.n subsection.
- Each operation has a signature and a return value.
- The common rules: required sections have content, cites are in the graph, diagrams render.

## Generators

| Tool | Kind | Status |
| --- | --- | --- |
| generate_diagram | context | Exists |
| generate_table | interfaces | Exists |
| generate_table | operations | Planned: the methods of one interface with their signatures |
| generate_table | types | Planned: the types that public operations use |
| generate_table | callers | Planned: the callers of each interface |

## What the code graph supplies

The graph supplies the public symbols, their signatures, their callers and their callees. It does not supply fields (see the README limits), the meaning of an error, preconditions or compatibility promises. The agent reads the code and the doc comments for these, and the user confirms them.
