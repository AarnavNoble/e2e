---
'@e2e-dev/web': patch
---

Fix `click()` and `hover()` on Chromium failing with `ACTION_FAILED` on a page that turns off pointer events while it scrolls. A retry now leaves a target that is already in view where it is, as Playwright does, so the page can turn pointer events back on.
