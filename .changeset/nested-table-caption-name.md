---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` naming a cell, row, or button that holds a nested table with a `<caption>` from the nested table's cells. The nested table now adds only its caption, so `getByRole('cell', { name: 'Tracking events', exact: true })` finds a cell whose detail table has the caption "Tracking events", as Playwright does.
