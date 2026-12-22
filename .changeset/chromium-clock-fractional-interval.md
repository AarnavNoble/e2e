---
'@e2e-dev/web': patch
---

Fix `context.clock.runFor()` on Chromium skipping `setInterval` ticks when the delay is less than 1 ms.
