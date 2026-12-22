---
'@e2e-dev/web': patch
---

Fix `click()`, `hover()`, and `tap()` on Chromium pressing the nearest whole pixel instead of the element's centre. Like Playwright, the pointer now lands on the exact centre, so a seek bar at a fractional position reads 50.00% instead of 50.03%.
