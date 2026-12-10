---
'@e2e-dev/core': patch
'e2e': patch
---

In `e2e mcp`'s `run_code`, a locator from a `screen` query and one from `screen.locator(selector)` now combine in `or`, `filter({ has })`, `dragTo`, and `screen.locator(selector, { within })`, instead of failing with `INVALID_LOCATOR`.
