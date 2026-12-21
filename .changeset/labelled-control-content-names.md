---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` reading a row or cell name from the content of a `<button>`, `<output>`, or form-associated custom element that a `<label>` names. The control now adds its label text, so `getByRole('row', { name: 'Notifications' })` finds a row whose custom switch is labelled "Notifications".
