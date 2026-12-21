---
'@e2e-dev/web': patch
---

Fix `app.errors` on Chromium giving an empty `name` for an uncaught error that a function constructor built, such as `AxiosError` from older axios versions. The entry now has the error's own `name`, as Playwright reports it. A thrown plain object still has an empty `name`.
