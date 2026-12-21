---
'@e2e-dev/web': patch
---

Fix `locator.focus()`, `locator.press()`, and `locator.pressSequentially()` in Chromium failing with `ACTION_FAILED` when the element's focus handler moves focus to another field, as a search box that opens a popover does. As in Playwright, the action now succeeds and the keys go to the field that holds focus.
