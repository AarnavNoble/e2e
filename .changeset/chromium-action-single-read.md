---
'@e2e-dev/web': patch
---

Speed up locator actions such as `check()`, `click()`, and `fill()` on Chromium on large pages when the locator uses only test ids, placeholders, text, and CSS selectors without pseudo-classes. Such an action now takes about as long as `count()` when the page did not change after the locator found its element, not twice as long.
