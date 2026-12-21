---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium failing with `ACTION_FAILED` on a drag source marked `aria-disabled="true"`. Like Playwright, it no longer waits for the source to be enabled.
