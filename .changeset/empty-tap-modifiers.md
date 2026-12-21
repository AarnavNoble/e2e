---
'@e2e-dev/core': patch
'@e2e-dev/web': patch
---

Fix `click({ modifiers: [] })` and `tap({ modifiers: [] })` still sending a key held with `screen.keyboard.down()`. An empty list now releases the held modifiers for that click and restores them afterward, as in Playwright. `modifiers: []` beside `position` now fails with `INVALID_ARGUMENT`, like any other `modifiers` list there, because that path cannot release held keys yet.
