---
'@e2e-dev/web': patch
---

Fix `context.clock.pauseAt()` on Chromium dropping a time set with `setFixedTime()` on an open page, so `Date.now()` and `new Date()` moved with `runFor()` and `fastForward()`. They now stay at the fixed time while the timers advance, as Playwright does.
