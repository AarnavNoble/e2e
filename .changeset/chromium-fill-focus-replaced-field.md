---
'@e2e-dev/web': patch
---

Fix `locator.fill()` and `locator.clear()` in Chromium failing with `ACTION_FAILED` when the app replaces the field with a focused copy as it takes focus. The action now finds the replacement within its timeout and fills it.
