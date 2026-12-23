---
'@e2e-dev/web': patch
---

Fix `context.setViewport()` on headless Chromium firing the page's `resize` event before `window.outerWidth` and `outerHeight` change, so a layout chosen from the outer size in a `resize` handler stayed one viewport behind. The handler now reads the new outer size, as in Playwright.
