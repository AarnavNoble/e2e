---
'@e2e-dev/web': patch
---

Fix actions on Chromium failing with "the frame it is in is hidden, or something covers the frame" on an element in a tall iframe inside a scrollable panel. The action now scrolls each panel that clips the element's point in the iframe, as Playwright does.
