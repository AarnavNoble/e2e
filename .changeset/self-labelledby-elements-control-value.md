---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `getByRole()` on Chromium dropping a control's own value from its name when its `ariaLabelledByElements` lists the control itself. A combobox showing `West` with `ariaLabelledByElements = [regionLabel, combobox]` is now named `Region West`, as Playwright names it.
