---
'@e2e-dev/web': patch
---

Fix `locator.fill()` in Chromium failing with "the page changed while the input was sent" when the app replaces a date, time, color, or range input with a focused copy as it takes focus. The action now finds the replacement within its timeout and fills it, as it already did for text fields.
