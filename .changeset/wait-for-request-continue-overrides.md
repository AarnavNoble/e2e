---
'@e2e-dev/web': patch
---

Fix `context.waitForRequest()` returning the request as the page sent it after a route changed it with `route.continue({ url, method, headers, postData })`. The returned request now shows the overrides that were sent, like `waitForResponse().request`.
