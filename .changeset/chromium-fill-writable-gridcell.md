---
'@e2e-dev/web': patch
---

Fix `fill()` and `clear()` on Chromium refusing an element as read-only because its `contenteditable` container has `aria-readonly="true"`. The element's own `aria-readonly` decides, as in `toBeEditable()` and Playwright, so a grid cell with `aria-readonly="false"` in a read-only grid is filled.
