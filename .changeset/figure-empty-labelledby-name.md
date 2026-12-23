---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `toHaveAccessibleName()` and `getByRole()` naming a `<figure>` or `<fieldset>` after its `<figcaption>` or `<legend>` when its `aria-labelledby` target is empty. It now gets the empty name, as in Playwright and Chrome's accessibility tree.
