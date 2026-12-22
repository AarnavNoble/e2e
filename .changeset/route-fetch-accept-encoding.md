---
'@e2e-dev/web': patch
---

Fix `route.fetch()` on Chromium sending no `Accept-Encoding` header. It now sends `accept-encoding: gzip,deflate,br` when the request has none, the same as Playwright, so servers that compress by `Accept-Encoding` answer as they would in the browser.
