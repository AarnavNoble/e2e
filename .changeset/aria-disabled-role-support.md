---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `isEnabled()`, `toBeEnabled()`, `click()`, `fill()`, `getByRole(..., { disabled: true })`, and raw `role=...[disabled]` selectors treating `aria-disabled="true"` as disabled on an element whose role does not support it, such as a `<div>`, a `<li>`, an `<a>` without `href`, or a contenteditable editor. As in Playwright, these elements are enabled.
