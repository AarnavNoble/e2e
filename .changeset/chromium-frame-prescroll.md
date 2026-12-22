---
'@e2e-dev/web': patch
---

Fix `click()` and other pointer actions on Chromium failing with "it is disabled" on an offscreen iframe control that the page enables once it scrolls into view. The action now scrolls the control into view before it waits for it to turn enabled, as Playwright does.
