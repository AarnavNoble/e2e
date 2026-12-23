---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `textContent()`, `toHaveText`, and `toContainText` on an element that is not rendered and also sets `visibility: hidden` dropping text such as `<noscript>` content. `<div hidden style="visibility:hidden">Shipping help. <noscript>Enable JavaScript.</noscript></div>` now reads its full DOM text, as `innerText` does and as the same element without `visibility: hidden` already reads.
