---
'@e2e-dev/electron': patch
---

Fix `isEnabled()`, `toBeEnabled()`, and `getByRole(..., { disabled: true })` treating `aria-disabled="true"` as disabled on an element whose role does not support it, such as a `<div>`, a `<li>`, or an `<a>` without `href`. As in Playwright, these elements read as enabled.
