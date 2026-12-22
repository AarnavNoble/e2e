---
'@e2e-dev/web': patch
---

Fix `locator.selectOption()`, `locator.fill()` on a date input, and `locator.setInputFiles()` with a file from memory or `[]` failing with `ACTION_FAILED` on Chromium when the page declares its own top-level `Event` class. The page's `input` and `change` handlers now run, as they do with Playwright.
