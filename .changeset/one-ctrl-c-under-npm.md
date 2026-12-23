---
'e2e': patch
---

Fix one Ctrl-C force-stopping `e2e run` when it was started through `npm test` or `npx e2e run` with bash as the shell (the macOS default). In a terminal, npm forwards the signal on top of the terminal's own, and the copy that arrives within a few milliseconds no longer counts as a second press; signals sent without a terminal are handled as before.
