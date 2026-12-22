---
'@e2e-dev/web': patch
---

Fix `click()` on the `<label>` of a disabled control on Chromium: it now waits until the control is enabled, as Playwright does, instead of clicking at once and leaving the control unchanged.
