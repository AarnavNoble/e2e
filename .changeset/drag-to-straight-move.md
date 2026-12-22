---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium moving the pressed pointer over the midpoint between the source and the target. It now starts the drag inside the source and then moves straight to the target, so a sortable list that swaps items as the pointer enters them ends in the same order as with Playwright.
