---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `textContent()`, `toHaveText`, and `toContainText` adding the text of an SVG `<title>` or `<desc>` inside `<text>` when the element also holds an open shadow root. `<svg><text><title>Seat</title>19C</text></svg>` now reads `19C`, as `innerText` does.
