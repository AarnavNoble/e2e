---
'@e2e-dev/web': patch
---

On Chromium, a request with an empty body, such as `fetch(url, { method: 'POST', body: '' })`, had a `postData` of `""`. It now has no `postData`, the same as on Firefox and in Playwright.
