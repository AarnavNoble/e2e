---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `role=` selectors on Chromium naming an SVG by the text of its child `<title>` when that `<title>` has an `aria-label`. The SVG now takes the `aria-label` as its name, as Playwright does.
