---
'@e2e-dev/web': patch
---

Fix `screen.screenshot()` and `toHaveScreenshot()` on Chromium capturing fallback text while a web font is still loading. The capture now waits for the page's fonts to load first, as Playwright does.
