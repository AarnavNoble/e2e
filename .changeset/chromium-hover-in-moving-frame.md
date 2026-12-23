---
'@e2e-dev/web': patch
---

Fix `hover()` on Chromium failing with `ACTION_FAILED` ("the frame it is in is still moving") on a still element inside an iframe that the host page keeps moving, such as a floating player. As with `click()`, a hover now waits only for the element to stop moving inside its frame, as in Playwright.
