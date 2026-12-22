---
'@e2e-dev/web': patch
---

Fix Chromium pages ignoring a replaced `Date.now` and throwing `TypeError` on a replaced `performance.now` after a `context.clock` call. Apps can now wrap both functions, as in Playwright.
