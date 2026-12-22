---
'@e2e-dev/web': patch
---

Fix `route.fulfill()` taking the first `content-type` header when `headers` sets it twice in different case, such as `{ ...defaults, 'Content-Type': 'application/problem+json' }`. The last one now wins, as in Playwright.
