---
'@e2e-dev/web': patch
---

Fix `click()` and `tap()` on a contenteditable inside a `role=button` or link container on Chromium succeeding when another element in that container covers it. The action now fails with `ACTION_FAILED` like other covered targets, instead of clicking the covering element.
