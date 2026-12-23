---
'@e2e-dev/electron': patch
---

Fix every object an Electron app passed to `console.*`, from a window or the main process, staying in the app's memory for the rest of the run. The engine now releases them once it has read the line, and `console.log(Symbol('id'))` is logged as `Symbol(id)` instead of `undefined`.
