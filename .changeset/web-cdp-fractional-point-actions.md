---
'@e2e-dev/web': patch
---

Fix `screen.tapAt()`, `screen.doubleTapAt()`, and mouse `screen.swipe({ from, to })` on Chromium rounding a fractional point to whole pixels. The page now gets the exact point you pass, such as touch `clientX` 99.5 instead of 100, as Playwright does.
