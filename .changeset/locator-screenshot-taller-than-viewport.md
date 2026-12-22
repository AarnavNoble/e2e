---
'e2e': patch
'@e2e-dev/web': patch
---

Fix `expect(locator).toHaveScreenshot()` comparing only the part inside the viewport of a match larger than the viewport. Engines that capture `fullPage`, such as web and Electron, now compare the whole match, as Playwright does. On a page past the size the browser captures in one screenshot, such as 32,767 pixels in Firefox, the web engine now refuses the full-page capture with `UNSUPPORTED_CAPABILITY`, and the match is compared inside the viewport as before.
