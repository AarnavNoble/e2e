---
'@e2e-dev/web': patch
---

Fix `fill()` and `clear()` on a `<textarea>` below the fold in Chromium leaving it partly out of view. The whole textarea now scrolls into view, as in Playwright.
