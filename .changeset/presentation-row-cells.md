---
'@e2e-dev/web': patch
---

Fix the raw `role=cell` selector on Chromium matching the cells of a `<tr role="presentation">` or of a row in a presentational `<tbody>`, `<thead>`, or `<tfoot>`. `screen.locator('role=cell')` now counts the same cells as `getByRole('cell')` and Playwright.
