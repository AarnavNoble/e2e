---
'@e2e-dev/web': patch
---

Fix the status text of a `route.fulfill()` response on Chromium to match Playwright: `418` is `I'm a teapot`, `306` is `Switch Proxy`, and `509` is `Unknown`.
