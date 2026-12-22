---
'@e2e-dev/web': patch
---

Fix `locator.fill()` on Chromium failing with `ACTION_FAILED` ("did not keep keyboard focus") on a `contenteditable` editor with `display: contents`, which cannot take focus. The text now goes into the editor, as in Playwright.
