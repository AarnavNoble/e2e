---
'@e2e-dev/web': patch
---

Fix the `role=` selector in `screen.locator()` on Chromium naming a row differently from `getByRole()` and Playwright when the row holds a custom listbox, a native select with a hidden placeholder option, a file input, a labelled button, or a button labelled by a hidden element. `screen.locator('role=row[name="Ada Choose File"s]')` now finds a row with a name cell and a file input.
