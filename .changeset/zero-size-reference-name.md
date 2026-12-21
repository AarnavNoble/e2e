---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` adding `aria-hidden` text to a name when the `aria-labelledby` target or `<label>` sits in a zero-size box. A shown label such as an absolutely positioned menu anchor with `width: 0; height: 0` now gives "Permissions", not "Permissions ⚙", as in Playwright.
