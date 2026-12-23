---
'@e2e-dev/web': patch
---

Fix a `context.route()` handler sometimes running for the target of a cross-origin redirect on Chromium, so a route that counts, changes, or mocks requests saw the redirect hop on some requests. The handler now runs only for the first request and the redirect is followed without routing, as in Playwright.
