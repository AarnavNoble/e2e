---
'@e2e-dev/web': patch
---

Fix `focus()` and `press()` on Chromium leaving focus on the page body for a focusable MathML element such as `<math tabindex="0">`, so its key handlers now get the keys as in Playwright.
