---
'@e2e-dev/web': patch
---

Fix `click()` and other pointer actions on Chromium on an element larger than its iframe. They pressed the centre of the part inside the iframe's own viewport, which could edit the wrong line or fail with "another element would receive the click". They now press the centre of the part the page viewport shows, as Playwright does.
