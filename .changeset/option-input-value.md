---
'e2e': patch
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `inputValue()` and `toHaveValue()` reading an `<option>` as its `value` attribute, whether or not it was selected, so a test aimed at an option instead of its `<select>` passed. Both now refuse an option as not a form control, as Playwright does.
