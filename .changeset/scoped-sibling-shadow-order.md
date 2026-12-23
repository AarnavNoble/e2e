---
'@e2e-dev/web': patch
---

Fix a scoped CSS locator that starts with `:scope ~` or `:scope +` on Chromium listing a later sibling's shadow-root matches in the wrong order. `locator(':scope ~ article button', { within })` now lists the light-DOM matches of all later siblings before their shadow-root matches, and a selector list keeps document order, as in Playwright.
