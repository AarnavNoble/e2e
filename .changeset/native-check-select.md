---
"@e2e-dev/web": patch
---

Fix `check()` skipping the click when the page defines a `checked` getter on the box, such as a tri-state "select all". Also fix `selectOption()` on Chromium failing to match an option whose `value` getter the page redefines, and writing through a `selectedIndex` setter the page defines. Both actions now use the native state, as Playwright does.

On Chromium, `role=` selectors with `[checked]` or `[selected]` now read the native state too, so they agree with `isChecked()`.
