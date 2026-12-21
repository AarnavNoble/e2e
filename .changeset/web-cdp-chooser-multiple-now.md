---
'@e2e-dev/web': patch
---

Fix `locator.setInputFiles()` on Chromium uploading only the first of several files through a file chooser whose input the app made single after it opened the chooser. The call now fails with `INVALID_ARGUMENT`, as it does with Playwright.
