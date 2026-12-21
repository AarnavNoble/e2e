---
'@e2e-dev/web': patch
---

Fix `locator.selectOption()` on Chromium failing at once with "Element is not a <select> element" on a disabled or hidden placeholder that stands in for the select while its options load. It now waits for the element to be visible and enabled within the action timeout, and selects from the `<select>` that replaces it, as Playwright does.
