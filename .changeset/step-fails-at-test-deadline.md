---
'@e2e-dev/core': patch
'e2e': patch
---

A test whose timeout arrives during a wait such as `waitFor` is reported as `timed-out` with the step cancelled. The wait ends at the test deadline too, and when it ended a moment ahead of the timeout the test was reported as `failed` with `operation timed out` instead.
