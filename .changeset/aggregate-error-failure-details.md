---
'@e2e-dev/core': patch
'e2e': patch
---

Include individual errors in `AggregateError` failures so refused connections have a reason in terminal output, JSON and JUnit reports, and hook failure messages.
