---
'@e2e-dev/web': patch
---

Fix `route.fulfill()` on Chromium leaving out `Vary: Origin` when it adds `Access-Control-Allow-Origin` to a cross-origin response. It now adds `Origin` to `Vary`, or appends it to a `Vary` the handler set, as Playwright does.
