---
'@e2e-dev/web': patch
---

Fix `context.waitForResponse()` on Chromium returning an empty body for a `<link rel="prefetch">` response. `text()` and `json()` now return the prefetched bytes, as in Playwright.
