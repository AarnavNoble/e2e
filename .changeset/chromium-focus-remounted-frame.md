---
'@e2e-dev/web': patch
---

Fix `locator.fill()`, `clear()`, `focus()`, `press()`, and `pressSequentially()` in Chromium failing with "the page changed while the input was sent" or "the tab closed while the input was sent" when moving focus to the element makes the app remove or reload its frame. The action now finds the element in the new frame within its timeout and acts on it, as Playwright does.
