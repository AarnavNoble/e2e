---
'@e2e-dev/core': patch
'e2e': patch
'@e2e-dev/web': patch
---

A locator built from an engine's own locator, such as `screen.locator()` on a web or Electron screen, and one from `screen` or another screen you hold now reads that screen. `filter({ has })` and `or()` used to read one part on the first screen and the other on the active one, so an action could reach a control on another screen. Parts from two different screens throw `INVALID_LOCATOR`. [context](https://e2e.com/docs/reference/context)
