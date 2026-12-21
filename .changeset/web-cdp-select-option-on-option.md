---
'@e2e-dev/web': patch
---

Fix `locator.selectOption()` on Chromium changing the `<select>` when the locator matches one of its `<option>` elements inside a wrapping `<label>`. It now fails with `ACTION_FAILED` ("Element is not a <select> element") as it does without the label, and as Playwright does.
