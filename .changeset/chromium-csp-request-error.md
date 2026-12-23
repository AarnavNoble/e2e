---
'@e2e-dev/web': patch
---

On Chromium, a `trackRequests()` entry for a request that the page's Content Security Policy blocked now has `error: 'csp'`, as in Playwright, instead of `'failed'`. Network traces show the same reason.
