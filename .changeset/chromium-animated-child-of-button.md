---
'@e2e-dev/web': patch
---

Fix `click()`, `tap()`, and other pointer actions on Chromium failing with `ACTION_FAILED` ("it is still moving") on an animated child of a still button, such as a bouncing cart badge. As in Playwright, the action now waits for the enclosing button, checkbox, or radio to stop moving, not the child.
