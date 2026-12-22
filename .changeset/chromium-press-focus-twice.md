---
'@e2e-dev/web': patch
---

Fix `locator.press()` and `locator.focus()` in Chromium leaving focus on a child editor that the element mounts on its first focus. Focus now returns to the element before the key goes out, as in Playwright, so a grid cell gets its own arrow keys.
