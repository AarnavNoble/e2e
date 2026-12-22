---
'@e2e-dev/web': patch
---

Fix `click()` and other pointer actions on Chromium failing with "the frame it is in is hidden" on an element in a fixed iframe that sticks out past the viewport edge. The action now aims at the part of the element that is on screen, as Playwright does.
