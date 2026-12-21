---
'@e2e-dev/web': patch
---

Fix `locator.fill()` and `locator.clear()` in Chromium acting on the whole value of an input or textarea whose focus handler moves the caret. They now work from that caret, as in Playwright: `fill()` inserts the text there and `clear()` keeps the text before it.
