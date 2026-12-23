---
'@e2e-dev/web': patch
---

Fix the `role=` selector in `screen.locator()` on Chromium leaving out the value of a text input, select, or slider that `aria-labelledby` references directly. `screen.locator('role=button[name="Ship to Berlin"]')` now finds a button labelled by a `Ship to` span and an input with the value `Berlin`, as in Playwright and `getByRole()`.
