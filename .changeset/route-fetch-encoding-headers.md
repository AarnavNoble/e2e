---
'@e2e-dev/web': patch
---

Fix `route.fetch()` on Chromium dropping `content-encoding` and reporting the decoded `content-length` for a compressed response. Its `headers` now keep the upstream values, as on Playwright, and `body()` stays decoded.
