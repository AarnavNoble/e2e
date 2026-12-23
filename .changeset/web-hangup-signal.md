---
'@e2e-dev/web': patch
---

Fix Playwright closing the browser on `SIGHUP` before tests and `launch()` callers can clean up.
