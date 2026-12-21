---
'@e2e-dev/web': patch
---

Fix `locator.fill()` on Chromium failing with `ACTION_FAILED` "Malformed value" for a value that a date, time, color, or range input cannot store, such as `2027-02-29`. The input now takes the value as Chromium sanitizes it (an empty date, a default range, black), as it does with Playwright.
