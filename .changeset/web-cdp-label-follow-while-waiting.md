---
'@e2e-dev/web': patch
---

Fix `fill()`, `clear()`, `check()`, `uncheck()`, and `selectOption()` on a `<label>` on Chromium when the app points the label at another control while the action waits. They now act on the control the label names when it becomes ready, as Playwright does, instead of waiting on the first control until the timeout.
