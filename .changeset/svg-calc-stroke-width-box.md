---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `locator.boundingBox()` on Chromium leaving out the stroke of an SVG shape whose `stroke-width` uses `calc()`, so a `<line>` with `stroke-width="calc(2px + 2%)"` had a height of 0. The box now includes the stroke, as Playwright's does.
