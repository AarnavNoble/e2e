---
'@e2e-dev/electron': patch
---

Fix `@e2e-dev/electron` so `app.logs`, `screen.logs`, and `app.errors` drop page-authored console and uncaught-error events from windows showing local `file:` pages outside the app directory.
