---
'@e2e-dev/web': patch
---

Fix `hover()` on Chromium during a manual HTML5 drag (`hover()`, `mouse.down()`, `hover()`, `mouse.up()`) failing when the app's `dragstart` hides the target, or moving the pointer a second time when `dragstart` shifts it. The hover now moves the pointer once and resolves, as in Playwright.
