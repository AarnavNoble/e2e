---
'@e2e-dev/web': patch
---

Fix `tap()`, `click()`, `doubleTap()`, `secondaryTap()`, `check()`, and `uncheck()` on Chromium pressing again after an element moved away and the first press landed in an iframe under it. They now fail with an `ACTION_FAILED` error that says the input may have reached the app, and when every press was blocked until the timeout, the error says why the element could not take the action.
