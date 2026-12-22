---
'@e2e-dev/web': patch
---

Fix `context.clearCookies()` with a filter on Chromium failing with `ENGINE_FAILURE` and clearing nothing when the filter matched a cookie without a name, such as one set by `Set-Cookie: legacy-session`. It now clears the matched cookies, as Playwright does.
