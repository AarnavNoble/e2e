---
'@e2e-dev/web': patch
---

On Chromium, `dragTo()` no longer fails with "another element would receive the click" when the app's `dragstart` shows a drop hint over a target that was clear before the press. The drop lands at the target's point, as in Playwright.
