---
'@e2e-dev/web': patch
---

Fix `click({ modifiers })` on Chromium releasing a modifier held with `keyboard.down()` before it presses the requested one. Like Playwright, it now presses and releases modifiers in Alt, Control, Meta, Shift order, so swapping Shift for Control keeps one modifier held throughout.
