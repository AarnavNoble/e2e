---
'@e2e-dev/web': patch
---

Fix an init script on Chromium reading the host locale and color scheme in a tab from `context.newScreen()` or a popup. It now sees the `web({ locale, colorScheme })` values from the first document, matching Playwright.
