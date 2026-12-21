---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix endless CSS animations on Chromium ignoring `animation-play-state` after any screenshot, so a ticker's Pause button or hover-to-pause stopped working. After `screen.screenshot()`, `locator.screenshot()`, `toHaveScreenshot()`, or an agent observation, the animation now goes on from where it was.
