---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium dropping on a target that only the drag's start shows. Like Playwright, it now waits for the target to show before moving the pressed source, and fails if the target stays hidden.
