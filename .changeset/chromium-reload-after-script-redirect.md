---
'@e2e-dev/web': patch
---

Fix `reload()`, `back()`, and `forward()` failing on Chromium with `ACTION_FAILED: navigation failed` when the page loads and then its own script redirect fails, for example `location.replace()` to a server that is down. They now resolve like Playwright, and the page shows the browser's error page.
