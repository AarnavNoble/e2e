---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `toHaveText`, `toContainText`, and `textContent()` on an element that contains an open shadow root dropping the line breaks of a block at the start or end of an inline child. `From<span style="display: inline-block"><b style="display: block">Kyoto</b></span>JST` now reads `From Kyoto JST`, as `innerText` does.
