---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium moving a pointer drag to the target's new place when the drag's first move inside the source moved the target, so a column resize handle dragged onto the next handle went too far. Pointer drags now end at the target point found before that move, as in Playwright.
