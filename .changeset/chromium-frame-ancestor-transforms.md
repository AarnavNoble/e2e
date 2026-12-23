---
'@e2e-dev/web': patch
---

Fix `click()` and other actions on Chromium missing an element in an iframe inside a modal dialog under a transformed ancestor, inside an inline element with a `transform`, or under a `perspective` wrapper.
