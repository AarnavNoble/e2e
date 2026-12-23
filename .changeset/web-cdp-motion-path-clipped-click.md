---
'@e2e-dev/web': patch
---

Fix `click()` and `tap()` on Chromium failing with "another element (html) would receive the click" on an element that a CSS motion path (`offset-path`) rotates while the viewport clips part of it. The action now aims at the middle of the element's visible part, as Playwright does.
