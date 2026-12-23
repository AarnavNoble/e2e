---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` leaving out a hidden `<figcaption>` or `<legend>` when they name a cell, row, or button that holds the `<figure>` or `<fieldset>`. The hidden caption is now part of the name, so `getByRole('cell', { name: 'ACME Rising', exact: true })` finds a cell that holds a figure with the hidden caption "Rising", as Playwright does.
