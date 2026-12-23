---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `toHaveScreenshot()` on Chromium and Electron drawing an endless CSS animation that fills backwards, or has a negative delay, at a frame of the animation. A blinking badge or a bouncing loader is now drawn without the animation, as in Playwright, so a change to it fails the comparison.
