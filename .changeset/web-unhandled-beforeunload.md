---
'@e2e-dev/web': patch
---

Fix `navigate()`, `reload()`, `back()`, and link clicks failing with `APP_NOT_OPEN` on a page with an unsaved-changes guard when no `context.onDialog` handler is registered.

An unhandled `beforeunload` dialog is now accepted and the page leaves, as in Playwright. Register `context.onDialog('dismiss')` to stay on the page.
