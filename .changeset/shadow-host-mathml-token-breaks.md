---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `textContent()`, `toHaveText`, and `toContainText` on Chromium joining MathML tokens when the element holds an open shadow root. `Copay <math><mn>25</mn><mo>+</mo><mn>10</mn></math> USD` now reads `Copay 25 + 10 USD`, as Playwright's `innerText()` does.
