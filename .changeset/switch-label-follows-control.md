---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix state reads and actions on a `<label role="switch">` that wraps a checkbox stopping at the label. `isEnabled()`, `isChecked()`, `toBeDisabled()`, `click()`, and `check()` now follow the label to its checkbox, as Playwright does, so `click()` on a switch label whose checkbox is disabled waits for the checkbox to become enabled instead of passing without checking anything.
