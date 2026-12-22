---
'@e2e-dev/web': patch
---

Fix a source or `{ path }` init script on Chromium running at the top level of the page. A top-level `const` in `context.addInitScript` or `web({ initScripts })` no longer collides with the page's own declaration, and a top-level `return` no longer fails the script, matching Playwright.
