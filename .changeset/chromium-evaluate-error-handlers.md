---
'@e2e-dev/web': patch
---

Fix `screen.evaluate()` on Chromium so that an error thrown by code it started, such as a timer, reaches the page's `window.onerror` with its message instead of `Script error.`, and a rejection it leaves unhandled fires `unhandledrejection`, as in Playwright.
