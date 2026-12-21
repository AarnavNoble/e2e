---
'@e2e-dev/web': patch
---

Fix `locator.setInputFiles([])` on Chromium emptying the `FileList` that the app kept from the previous selection. The input now gets a new empty list, as it does with Playwright.
