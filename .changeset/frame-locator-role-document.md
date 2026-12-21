---
'@e2e-dev/web': patch
---

Fix `frameLocator()` on Chromium finding no frame when the `<iframe>` has `role="document"`, as an embedded document preview does. Locators inside such a frame now match, as in Playwright.
