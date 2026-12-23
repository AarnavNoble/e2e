---
'@e2e-dev/web': patch
---

Fix `route.continue({ headers })` on Chromium dropping the page's `Authorization` header from a same-origin redirect, so the redirected endpoint saw an anonymous request. The header now stays on a same-origin redirect, as in Playwright.
