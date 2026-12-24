---
'@e2e-dev/decision': patch
---

Allow `decisionExecutor` to record a step for replay when one visible text proves it completed: a status, alert, or log message, a heading, or short text on an element with a test ID.

When a replay finishes without confirming its result, the decision model judges the current screen without repeating any action.
