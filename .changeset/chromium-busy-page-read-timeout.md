---
'@e2e-dev/web': patch
---

Fix locator assertions, `locator.waitFor()`, and `expect(screen).toHaveTitle()` in Chromium giving up up to 250 ms before their timeout while the page's main thread is busy. An element or title that appears inside the timeout no longer fails the step.
