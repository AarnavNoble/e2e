---
'@e2e-dev/web': patch
---

Fix `hover()` on Chromium failing with `LOCATOR_AMBIGUOUS`, or hovering another element after `first()`, when the hover inserts a second match above the element and moves it. `hover()` now moves to the same element again, as in Playwright.
