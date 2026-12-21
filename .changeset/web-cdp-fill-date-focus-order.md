---
'@e2e-dev/web': patch
---

Fix `locator.fill()` on Chromium running the `focus` handler microtasks of a date, time, color, or range input before the new value is set. A focus handler that reads the value in a microtask now sees the filled value, as in Playwright.
