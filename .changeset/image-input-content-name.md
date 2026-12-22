---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole()` leaving out the default `Submit` name of an `<input type="image">` with no `alt`, `title`, or label when it names a row, cell, button, or link from its content. A row with `Statement` and such an image button is now `Statement Submit`, as in Playwright.
