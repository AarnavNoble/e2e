---
'@e2e-dev/web': patch
---

Fix `app.basicAuth` on Chromium leaving the browser's HTTP cache on, so a fetch could return a stale cached response. `basicAuth` now disables the cache, as Playwright's `httpCredentials` does.
