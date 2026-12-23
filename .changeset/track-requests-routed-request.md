---
'@e2e-dev/web': patch
---

Fix `context.trackRequests()` recording a routed request as the page sent it: the entry kept the original `postData` after `route.continue({ postData })` changed the body, and on Chromium it had no `cookie` header although the browser sent one. A tracked request now shows the `route.continue` overrides and the cookies that were sent, like `waitForRequest()` and Playwright.
