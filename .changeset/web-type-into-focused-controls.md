---
'@e2e-dev/web': patch
---

Fix `locator.pressSequentially()` failing with "nothing that takes keystrokes has focus" when focus is on a button, a link, or a range, checkbox, or color input. This also happened with `delay` when a typed key moved focus to a button, such as a command menu. The keys now reach the focused control, as in Playwright.
