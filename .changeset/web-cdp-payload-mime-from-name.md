---
'@e2e-dev/web': patch
---

Fix `locator.setInputFiles()` on Chromium giving a file from memory with an empty `mimeType` an empty `File.type`. The type now comes from the file name's extension, or is `application/octet-stream` for an unknown extension, as it does with Playwright.
