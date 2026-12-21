---
'@e2e-dev/electron': patch
---

Fix `getByDisplayValue()` in Electron matching a checkbox, a radio button, or a custom ARIA widget by its value. It now matches only an input, a textarea, or a select, as on the web.
