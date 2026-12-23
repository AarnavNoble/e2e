---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium dropping beside a target narrower than one pixel, such as a thin bar in a dense SVG chart, when the app moves the target's frame by less than half a pixel during the drag. The drop now lands on the target's current position, as in Playwright.
