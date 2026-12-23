---
'@e2e-dev/web': patch
---

Fix `click()` and other actions on Chromium scrolling the page before acting on a fully visible element inside an `overflow: hidden` container that has CSS `zoom`, a fractional size, a rotation, an `overflow-clip-margin`, or an inline display. Menus that close on scroll no longer close before the click, which matches Playwright.
