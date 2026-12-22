---
"@e2e-dev/web": patch
---

Fix `route.fallback()` on Chromium waiting until the older route has answered the request. It now returns at once, and the older route runs after the handler ends, so code after `await route.fallback()` runs first, as in Playwright.
