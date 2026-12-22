---
'@e2e-dev/web': patch
---

Fix `locator.fill()` and `locator.clear()` in Chromium keeping the old text of a `<textarea>` whose focus handler moves the caret to the end when nothing is selected. The textarea now has its whole value selected when it takes focus, as in Playwright, so `fill()` replaces it.
