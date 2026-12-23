---
'@e2e-dev/web': patch
---

Fix `context.trackRequests()` on Chromium returning an empty body for a `<link rel="prefetch">` response, so `response.json()` threw. The tracked response now reads the prefetched bytes from the browser cache, as `waitForResponse()` and Playwright do.
