---
'@e2e-dev/web': patch
---

Fix `locator.click()` and other pointer actions failing with "it is outside the viewport" on Chromium when the target element defines its own `scrollIntoView()` method. The engine now scrolls with the browser's built-in method, as Playwright does, so the page's override no longer runs.
