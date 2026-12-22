---
'@e2e-dev/web': patch
---

Fix `click()` and `hover()` on Chromium scrolling the page when the element is hidden only inside a scrollable list, such as a dropdown menu. They now scroll only the list when that shows the element, as Playwright does, so a menu that closes on page scroll stays open.
