---
'@e2e-dev/web': patch
---

Fix `click()`, `dblclick()`, `check()`, and other mouse clicks on Chromium failing with `ACTION_FAILED` ("the frame it is in is still moving") on a still element inside an iframe that the host page keeps moving, such as a floating player. As in Playwright, a mouse click now waits only for the element to stop moving inside its frame. Touch actions still wait for the frame to stop moving.
