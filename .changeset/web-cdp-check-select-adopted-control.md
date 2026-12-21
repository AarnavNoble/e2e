---
'@e2e-dev/web': patch
---

Fix `locator.selectOption()`, `locator.check()`, and `locator.uncheck()` on Chromium rejecting a `<select>`, checkbox, or radio button that the app moved into the page from a same-origin iframe with `ACTION_FAILED`, including a visually hidden checkbox inside its `<label>`.
