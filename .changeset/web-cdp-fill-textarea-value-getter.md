---
'@e2e-dev/web': patch
---

Fix `locator.fill()` on Chromium leaving the end of the old text in a `<textarea>` whose `value` getter the page overrides, such as one from an input-mask library. The new text now replaces all of the old text, as in Playwright.
