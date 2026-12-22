---
'@e2e-dev/web': patch
---

Fix `locator.press()`, `locator.focus()`, and `locator.pressSequentially()` in Chromium failing with `LOCATOR_NOT_FOUND` when the app replaces the element with a different one as it takes focus, as a grid cell that turns into an editor does. The keys now go to whatever element has focus, as in Playwright.
