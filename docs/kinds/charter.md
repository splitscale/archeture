# Project Charter

Status: available. Kind id `charter`.

## Purpose

The charter states what you will build for a client, in or right after the first meeting. It comes before the agreement and before the BRD. It is top level: the problem, the goals, the solution with the least code, the scope, the deliverables, the milestones and the budget. The scope, the deliverables and the milestones are written so that you can paste them into the agreement.

## Sources

There is no normative standard for a charter. The kind uses these as informative sources:

- PMI, PMBOK Guide: the project charter and what it holds. In PMBOK the charter is internal and comes after the contract. Here it comes first and feeds the agreement.
- PRINCE2, project brief: it asks which options were considered, including products that exist already. https://prince2.wiki/management-products/project-brief
- Basecamp, Shape Up: the appetite (how much time or money the client will spend) and what is out of bounds. https://basecamp.com/shapeup
- UK Government Digital Service, "To build or to buy?" (2021): configure before you customise. https://technology.blog.gov.uk/2021/02/03/to-build-or-to-buy-thats-the-technology-question
- projectmanager.com, "What Is a Project Charter?": the common elements. https://www.projectmanager.com/blog/project-charter

The charter is not legal advice. Price, payment, the acceptance process, firm dates and risk allocation need the wording of the agreement.

## Meeting notes

Section 0 holds the notes of the meeting. In the app, click **Notes** in the header or press Ctrl + Alt + J, type a note and press Enter. Each note goes into Section 0 as one line with the time. Start a note with `?` for an open question, `!` for a risk, `x` for out of scope or `$` for money. Then click **Write with agent**: the agent drafts the other sections from the notes and asks about what they do not say.

## Outline

| Section | Title | Filled | Goes into the agreement |
| --- | --- | --- | --- |
| | Metadata | At creation: client, project, meeting date, attendees, status | No |
| 0 | Meeting notes | In the meeting | No |
| 1 | Problem | Statement, example, root cause, current workaround, appetite | Background only |
| 2 | Stakeholders and roles | ID SH-01, party, responsibility, decision maker | Yes |
| 3 | Goals and success measures | ID G-01, measure, target | No: a goal must not become a guarantee |
| 4.1 | Summary of the proposed solution | Three to five sentences | The approach only |
| 4.2 | Options considered | From the least code to the most, each chosen or rejected with a reason | No |
| 5.1, 5.2 | In scope, out of scope | ID S-01 and X-01, one checkable item each | Yes |
| 6 | Deliverables and acceptance | ID D-01, acceptance criterion, goal, scope item | Yes |
| 7 | Milestones | ID M-01, deliverables, target date, payment trigger | Yes |
| 8 | Budget and pricing model | Pricing model, estimate range, valid until | No: the agreement sets the price |
| 9 | Assumptions and constraints | ID A-01 or C-01, what happens if it is not true | Yes |
| 10 | Risks | ID R-01, impact, response, owner | No |
| 11 | Change control | Default text that you edit once | The process only |
| 12 | Decision and next steps | Outcome, next document, owner, due date | No |

The options in 4.2 go from the least code to the most: a change of process, a spreadsheet or shared document, a configured existing product, automation of existing tools, then custom code. This order is a summary of the sources above, not a published standard.

## Validate rules

- The client has at least one decision maker in Section 2 (error).
- Out of scope is not empty (error).
- Each deliverable has an acceptance criterion (error). "Done" or "delivered" is not a criterion (warning).
- Each deliverable names a goal and a scope item that exist, and each milestone names deliverables that exist (error).
- At least one option in 4.2 is not custom code (warning).
- Rows that go into the agreement contain no "TBD", "maybe", "I think" or "see Section" (warning).
- Each ID is used once (error).
- The common rule: required sections have content.

## Trace forward into the BRD

| Charter | BRD ([brd.md](brd.md)) |
| --- | --- |
| 1 Problem | 1.1 Business purpose |
| 5 Scope | 1.2 Business scope |
| 2 Stakeholders | 2 Major stakeholders and their needs |
| 3 Goals | 3.2 Mission, goals and objectives |
| 9 Constraints | 4.4 Business operational constraints, 6 Project constraints |

Each goal G-01 needs a BRD goal (BG-01) with the charter ID in its Charter column, or a note that it was dropped and why.
