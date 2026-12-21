---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `toHaveAccessibleName()` and `screen.tree()` reading only the visible text of a `<label>` or `<legend>` that has its own `aria-label`, `aria-labelledby`, or `title`. The control or fieldset now takes that label's accessible name, the same name `getByRole()` already matched.
