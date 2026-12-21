---
'@e2e-dev/web': patch
---

Fix a click on a file input on Chromium holding the file chooser so the input never fired `cancel`. Outside `locator.setInputFiles()`, the browser now handles the chooser as it does with Playwright: a headless browser closes it and the input fires `cancel`, and a headed browser opens the native file picker.
