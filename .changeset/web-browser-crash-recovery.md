---
'@e2e-dev/web': patch
---

Fix `app.open()` and `screen.navigate()` after a local Chromium crash. They launch a fresh browser in the existing `e2e session` or `e2e mcp` session.
