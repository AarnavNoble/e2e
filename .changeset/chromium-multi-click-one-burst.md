---
'@e2e-dev/web': patch
---

Fix `dblclick()` and `click({ count })` on Chromium waiting for the page to answer each press before sending the next. A page that re-renders after the first press, for example a gallery that shows a selection bar, could take the later presses on another element. All presses are now sent together, as in Playwright.
