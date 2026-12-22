---
'@e2e-dev/web': patch
---

Fix `click()` and other pointer actions on Chromium failing with "something covers the frame" on an iframe control under a fixed header of the host page. When the frame is covered at the control, the retry now also scrolls inside the iframe to move the control, as Playwright does.
