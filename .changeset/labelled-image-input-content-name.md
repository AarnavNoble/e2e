---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and the `role=` selector on Chromium naming a row or other content-named element by the `alt` of an `<input type="image">` inside it when that input has a `<label>`. `getByRole('row', { name: 'Invoice Download' })` now finds a row whose image button has `alt="PDF"` and is labelled "Download", as Playwright does.
