# Software Design Document (SDD)

Status: available. IEEE 1016-2009 names this document the Software Design Description. archeture calls it the Software Design Document. It goes one level below the SAD: modules, types, interfaces, algorithms and states. Where the project has a SAD, the SDD links to its views instead of repeating them.

## Purpose

The Software Design Document describes the design of the software in enough detail to build and maintain it. It goes below the architecture to the design elements, their attributes and their algorithms.

## Conforms to

- IEEE 1016-2009, Standard for Information Technology, Systems Design, Software Design Descriptions

The outline and the viewpoint list below are recalled from memory. Verify them against the standard before a release.

## Outline

| § | Section | Required | Render types | Source |
| --- | --- | --- | --- | --- |
| | Metadata | Yes | keyvalue | init |
| 1 | Introduction | No | (heading) | |
| 1.1 | Purpose | Yes | prose | agent |
| 1.2 | Scope | Yes | prose | agent |
| 1.3 | Definitions, acronyms and abbreviations | Yes | table | agent, define_term |
| 1.4 | References | Yes | prose | agent |
| 2 | Design stakeholders and concerns | Yes | table | agent |
| 3 | Design viewpoints | Yes | table | init |
| 4 | Design views | No | (heading) | |
| 4.1 | Context view | Yes | diagram, deflist | generate_diagram context |
| 4.2 | Composition view | Yes | diagram, deflist | generate_diagram component |
| 4.3 | Logical view | Yes | diagram, deflist | generate_diagram class |
| 4.4 | Dependency view | Yes | diagram, deflist | generate_diagram dependency |
| 4.5 | Information view | Yes | diagram, deflist | agent |
| 4.6 | Patterns use view | Yes | table | agent |
| 4.7 | Interface view | Yes | table, code | generate_table interfaces |
| 4.8 | Structure view | Yes | diagram, deflist | generate_diagram class |
| 4.9 | Interaction view | Yes | sequence, deflist | generate_diagram sequence |
| 4.10 | State dynamics view | Yes | diagram, deflist | agent |
| 4.11 | Algorithm view | Yes | prose, code | agent |
| 4.12 | Resource view | Yes | diagram, deflist | agent |
| 5 | Design overlays | No | rows | agent |
| 6 | Design rationale | Yes | adr | agent |
| 7 | Design languages | Yes | table | agent |

§3 lists the twelve IEEE 1016 viewpoints with the concerns that each one frames, in the same form as SAD §3.

## Metadata

| Key | Value |
| --- | --- |
| Project, System, Version, Repository | As in the SAD |
| Status | Draft |
| Conforms to | IEEE 1016-2009 |

## Validate rules

- The SAD rules for views and viewpoints, applied to §3 and §4.
- §7 names each diagram language that the document uses, for example UML class diagram and Mermaid.
- The common rules: required sections have content, cites are in the graph, diagrams render, diagrams have a discussion.

## Generators

All are existing SAD generators: generate_diagram context, component, class, dependency, sequence and generate_table interfaces. No new generator is needed.

## What the code graph supplies

The graph supplies the same facts as for the SAD. It does not supply fields, design patterns by name, or algorithms in words. The agent reads the code for these.
