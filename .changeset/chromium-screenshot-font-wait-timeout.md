---
'@e2e-dev/web': patch
---

Fix `screenshot()` on Chromium capturing fallback text when a web font loaded after half of the timeout, or after 5 seconds. The screenshot now waits for the page's fonts for the whole timeout, as Playwright does, and times out if they are still loading.
