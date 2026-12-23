---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `toHaveText`, `toContainText`, and `textContent()` on an element that holds an open shadow root reading the markup of a `<noscript>` fallback. `<article>Trail pack<bag-icon></bag-icon><noscript><img src="pack.jpg"></noscript></article>` now reads `Trail pack`, as `innerText` does.
