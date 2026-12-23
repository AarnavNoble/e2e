---
'@e2e-dev/web': patch
---

Fix `route.fetch()` on Chromium skipping the response's `Set-Cookie` headers when it rejects because the upstream body fails to decompress, so a session cookie that the response renewed was lost. The cookies are now stored before `route.fetch()` rejects, as in Playwright.
