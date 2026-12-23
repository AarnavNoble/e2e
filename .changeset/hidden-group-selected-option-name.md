---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` on Chromium adding a selected option inside a hidden group of a custom listbox to the name of the row or control around it. `getByRole('row', 'Priority New')` now finds a row whose listbox also keeps a hidden selected `Legacy` option, as Playwright does.
