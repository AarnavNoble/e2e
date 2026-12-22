---
'@e2e-dev/web': patch
---

Fix `response.text()` dropping a UTF-8 byte order mark at the start of a response body. `text()` from `context.waitForResponse()`, `route.fetch()`, and tracked requests now keeps it as `\uFEFF`, as Playwright does, so `json()` fails on a JSON body that starts with one.
