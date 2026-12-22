---
'@e2e-dev/web': patch
---

Fix `click()`, `hover()`, and other pointer actions on Chromium scrolling a partly visible target to the center of the viewport. They now scroll only as far as Playwright does: to the nearest edge for a partly visible target, to the center for a hidden one, and they honor `scroll-padding` and `scroll-margin`.
