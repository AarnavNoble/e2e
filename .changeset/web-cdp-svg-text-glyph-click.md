---
'@e2e-dev/web': patch
---

Fix `click()` and the other pointer actions on Chromium failing with `ACTION_FAILED` ("another element would receive the click") on SVG text whose box centre is empty space, such as a label drawn along a curve with `<textPath>`. The pointer now aims at a glyph of the text, as Playwright does.
