---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix screenshots on Chromium and Electron leaving a paused CSS animation at its current frame, so a scroll-reveal section below the fold was stored invisible in a `toHaveScreenshot()` baseline. A paused finite animation now jumps to its end for the capture, and a paused endless one is drawn at its start, as a running one is, as in Playwright.
