---
'@e2e-dev/web': patch
---

Fix `locator.click()` and `locator.hover()` failing with `ENGINE_FAILURE` on Chromium inside a custom element that defines its own `getAnimations()` method. The engine now reads animations with the browser's built-in method, as Playwright does.
