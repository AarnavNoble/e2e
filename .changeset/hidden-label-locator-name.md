---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `toHaveAccessibleName()` reading an empty name for a control that `getByRole()` found by its hidden `<label>`, `<legend>`, `<figcaption>`, or `<caption>`. It now reads that label's text, as Playwright does.
