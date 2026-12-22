---
'@e2e-dev/web': patch
---

Fix `click()` and `hover()` on Chromium failing with "another element (html) would receive the click" on a rotated element that the edge of its iframe partly hides. They now act on the visible part of the element, as they already did in the top-level page and as Playwright does.
