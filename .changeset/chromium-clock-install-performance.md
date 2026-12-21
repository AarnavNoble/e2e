---
'@e2e-dev/web': patch
---

Fix `context.clock.install()` on Chromium sometimes starting `performance.now()` 1 to 3 ms ahead of `Date.now()`, so after `context.clock.pauseAt()` a `requestAnimationFrame` callback could fire one tick early. Both clocks now start together at install, as in Playwright.
