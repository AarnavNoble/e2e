---
'@e2e-dev/web': patch
---

Fix `context.clock.runFor()` on Chromium leaving the last tick of a fractional `setInterval` (such as `1000 / 60`) pending when it is due exactly at the end of the run. Interval ticks now add up the same way as in Playwright.
