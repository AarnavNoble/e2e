---
"@e2e-dev/web": patch
---

Fix `fill()` and `clear()` on Chromium trusting a `type` or `readOnly` getter that the page defines on the field. They now use the native state, as Playwright does, so a writable field is no longer refused and a read-only one fails with `ACTION_FAILED` instead of passing with nothing typed. `screen.keyboard.type()` now refuses such a read-only field too.
