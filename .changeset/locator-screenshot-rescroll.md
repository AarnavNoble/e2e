---
'e2e': patch
---

Fix `expect(locator).toHaveScreenshot()` failing when content that loads during the assertion pushes the element out of view. The assertion now scrolls the element into view before every screenshot, as Playwright does.
