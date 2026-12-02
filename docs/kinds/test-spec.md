# Test Specification

Status: available. The profile is `src/kinds/test-spec.toml`.

## Purpose

The Test Specification tells what the team tests and what a correct result is. Each test case gives exact inputs and an expected result, so that another person can run the test and get the same verdict (SWEBOK V4 §5.2.4). Each item traces up to a feature or a requirement and down to a result.

## Conforms to

- ISO/IEC/IEEE 29119-3:2021, Software testing, Part 3: Test documentation
- SWEBOK Guide V4.0, Chapter 5, §5.1.4 Test Documentation, as a free summary

## Mapping to 29119-3 documents

29119-3 puts test documents in three levels: organizational, test management and dynamic (SWEBOK V4 §5.1.4). This kind covers the dynamic level and the approach part of the test plan.

| 29119-3:2021 document | Level | Section in this kind |
| --- | --- | --- |
| Test plan (approach and completion criteria only) | Test management | §3 |
| Test model specification | Dynamic | §4 |
| Test case specification | Dynamic | §5 |
| Test procedure specification | Dynamic | §6 |
| Test data requirements | Dynamic | §7 |
| Test environment requirements | Dynamic | §7 |

SWEBOK V4 uses the 2013 name "test design specification". The 2021 edition of 29119-3 calls the same document "test model specification". This kind uses the 2021 name and gives the 2013 name in §1.3.

These 29119-3 documents are not part of this kind: test policy, organizational test practices, test status report, test completion report, readiness reports, actual results, test execution log and incident report. They record the organization or the execution, and the code graph does not supply them.

## Outline

| § | Section | Required | Render types | Source |
| --- | --- | --- | --- | --- |
| | Metadata | Yes | keyvalue | init |
| 1 | Introduction | No | (heading) | |
| 1.1 | Purpose | Yes | prose | agent |
| 1.2 | Scope | Yes | prose | agent |
| 1.3 | Definitions, acronyms and abbreviations | Yes | table | agent, define_term |
| 1.4 | References | Yes | prose | agent |
| 2 | Test items and features | Yes | table | generate_table module, generate_table interfaces |
| 3 | Test approach | Yes | prose | agent |
| 4 | Test model | Yes | table | agent, with graph facts |
| 5 | Test cases | Yes | keyvalue, one block for each case | agent |
| 6 | Test procedures | Yes | table | agent |
| 7 | Test data and environment requirements | Yes | table | agent, with graph facts (configuration, dependencies) |
| 8 | Traceability | Yes | table | generate_table test_traceability |
| A | Appendix: existing test inventory | Yes | table | generate_table tests, generate_table untested |

§3 holds the test levels, the test techniques, the entry criteria and the completion criteria. §4 breaks each feature from §2 into test conditions. A test condition is one thing that the team checks.

## Test case fields (§5)

The fields come from 29119-3 and IEEE 829. Verify the field list against Annex A of 29119-3:2021 before a release.

| Field | Purpose |
| --- | --- |
| ID | A unique ID that logs, incidents and reports use |
| Objective | What the case checks, in one sentence |
| Condition | The condition from §4 that the case checks, as a mention: `[COND-001](#id:COND-001)`. Validate checks that the condition exists |
| Priority | No priority, Urgent, High, Medium or Low: the order of execution when time is short. |
| Traces to | The feature, requirement or component that the case covers |
| Preconditions | The state and the environment before the case runs |
| Inputs | Exact values. "A valid email" is not an input. "ana@example.com" is an input. |
| Expected result | The result that the team agrees on before the run |
| Status | Todo, Passed, Failed, Blocked, or a value that the user adds in the list. The user sets it after a run. |

The short fields (ID, objective, condition, priority, traces to) are rows of the key-value table of the case. Preconditions, inputs, expected result and status are headings below the table, with any Markdown under them: numbered lists, paragraphs, code blocks. The app shows them as more rows of the table. A table cell cannot hold these. Traces to holds mentions: Markdown links such as `[src/doc.rs ln 131, col 5](code:src/doc.rs:131:5)` `[Section 4, Test model](#s4)` and `[COND-001](#id:COND-001)`, a row of a table in this document.

## Test procedure fields (§6)

| Field | Purpose |
| --- | --- |
| ID | A unique ID |
| Cases | The case IDs in the order of execution |
| Setup | The steps before the first case |
| Steps | The steps for each case |
| Wrap-up | The steps after the last case |

## Metadata

| Key | Value |
| --- | --- |
| Project | As in the SAD |
| System | As in the SAD |
| Version | As in the SAD |
| Status | Draft |
| Conforms to | ISO/IEC/IEEE 29119-3:2021 |
| Repository | As in the SAD |
| Test items | The modules or the release under test |

## Validate rules

- Each §5 case has an expected result.
- Each §5 case has a value in Traces to.
- Each §4 test condition has at least one §5 case.
- Each case ID in §6 is a case in §5.
- Each case ID is unique.
- Each case has a priority from that list, and a status.
- The common rules: required sections have content, cites are in the graph, diagrams render.

## Generators

| Tool | Kind | Status | What it builds |
| --- | --- | --- | --- |
| generate_table | module | Exists | §2 test items |
| generate_table | interfaces | Exists | §2 features from public interfaces |
| generate_table | tests | Exists | Appendix A: test files and test functions, found by path and name patterns |
| generate_table | untested | Exists | Public interfaces that no test references |
| generate_table | test_traceability | Exists | §8: features and components against case IDs |

## What the code graph supplies

The graph supplies the modules and the public interfaces under test, the existing test files and functions, the calls from tests to code, configuration files and external dependencies. It does not supply the expected results, the priorities, the test levels or the completion criteria. The agent proposes these from the code and the SAD, and the user agrees on them.

## Links to other kinds (planned)

A §5 case can cite a SAD component or section. Then §8 traces from the architecture to the tests.
