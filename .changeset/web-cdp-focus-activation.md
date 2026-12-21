---
'@e2e-dev/web': patch
---

Fix `locator.press()`, `locator.pressSequentially()`, `locator.fill()`, and `locator.focus()` on Chromium focusing a main-frame element without user activation, so a `focus` handler that calls `requestFullscreen()` or `window.open()` works as it does in Playwright.
