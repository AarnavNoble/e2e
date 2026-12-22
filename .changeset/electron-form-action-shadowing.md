---
'@e2e-dev/electron': patch
---

Fix `tap()`, `fill()`, and other Electron actions failing or hanging inside forms with fields named after DOM properties, such as `getRootNode` or `parentElement`.
