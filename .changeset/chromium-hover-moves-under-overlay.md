---
'@e2e-dev/web': patch
---

Fix `hover()` on Chromium failing with `ACTION_FAILED` when the app answers the pointer by moving the element and covering it, for example with a drawer. A hover that reached the element now succeeds, as in Playwright.
