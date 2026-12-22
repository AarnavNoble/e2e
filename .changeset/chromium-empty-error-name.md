---
'@e2e-dev/web': patch
---

Fix `app.errors` on Chromium reporting the class name of an uncaught error whose own `name` is set to `''`. The entry now has an empty `name`, as Playwright's `pageerror` does, and keeps the error's `message`.
