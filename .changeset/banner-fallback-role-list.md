---
'@e2e-dev/web': patch
'@e2e-dev/dom': patch
---

Fix `getByRole('banner')` and `getByRole('contentinfo')` on Chromium missing a `<header>` or `<footer>` inside an element whose `role` list starts with a non-sectioning role, such as `role="feed region"`. The element's first supported role now decides whether it scopes the landmark, as in Playwright.
