---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `inputValue()`, `toHaveValue`, `isChecked()`, and `toBeChecked` reading a `value` or `checked` accessor that the page defines on the element, such as the unmasked digits an input-mask library returns. They now read the value the field shows and its native checked state, as Playwright does.
