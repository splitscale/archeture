+++
id = "blk_80fd"
section = "s3"
render_as = "prose"
cites = []
origin = "agent"
rev = 2
+++

**Test level.** The test level is acceptance testing. This specification includes no other test level.

**Execution.** A tester runs all tests manually. The specification includes no automated tests.

**Techniques.** The test cases shall use these test design techniques:

- Equivalence partitioning.
- Boundary value analysis.
- State transition testing.
- Scenario testing (use cases).
- Statement or branch testing.
- Error guessing.

**Completion criteria.** Testing is complete when these criteria are met:

- All test cases with the priority High pass.
- The tests execute at least 80% of the statements in `web/src/`.

The method to measure statement coverage during manual tests is not known.