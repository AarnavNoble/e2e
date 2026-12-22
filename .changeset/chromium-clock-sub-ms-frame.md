---
'@e2e-dev/web': patch
---

Fix `context.clock.runFor()` on Chromium firing a timer or `requestAnimationFrame` callback scheduled less than 1 ms ahead 1 ms late, so a 60 Hz `setInterval` and `requestAnimationFrame` animation could end one frame behind. As in Playwright, only a zero delay now waits 1 ms while the clock runs timers.
