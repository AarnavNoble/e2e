---
'@e2e-dev/web': patch
---

Fix `locator.click()` and other pointer actions on Chromium landing on a different row when the page re-renders a list in reaction to the action's own scroll, such as a chat that loads older messages at the top. The action now presses the target right after it scrolls to it, as Playwright does, so it opens the message it was given and not message 1.
