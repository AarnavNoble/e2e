---
'@e2e-dev/web': patch
---

Fix `click()` and the other pointer actions on Chromium scrolling the page before they act on a fully visible element inside a nested `<svg>`. The page now stays where it is, as in Playwright.
