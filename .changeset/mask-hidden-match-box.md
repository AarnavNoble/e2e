---
'e2e': patch
'@e2e-dev/core': patch
---

Fix `toHaveScreenshot({ mask })` on the web and Electron skipping a match that is hidden but keeps its box, such as one under `visibility: hidden`. The mask now covers its box, as Playwright does. A hidden match inside a frame is still skipped, so a hidden frame does not mask the page behind it. A custom engine gets this by setting `domClasses: true`, which now states that its located nodes are DOM elements.
