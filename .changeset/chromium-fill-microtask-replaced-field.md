---
'@e2e-dev/web': patch
---

Fix `locator.fill()` and `locator.clear()` in Chromium failing with "the page changed while the input was sent" when the app replaces the field with a focused copy in a microtask after it takes focus. The action now finds the replacement within its timeout and fills it, as it already did when the field is replaced synchronously.
