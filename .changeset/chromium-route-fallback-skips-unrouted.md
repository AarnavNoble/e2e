---
"@e2e-dev/web": patch
---

Fix `route.fallback()` on Chromium handing the request to an older route that `context.unroute()` removed after the request started. The removed route is now skipped, as in Playwright.
