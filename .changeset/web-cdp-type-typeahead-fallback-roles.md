---
'@e2e-dev/web': patch
---

Fix `locator.pressSequentially()` and `screen.keyboard.type()` on Chromium refusing keys with "nothing that takes keystrokes has focus" when focus is on a typeahead widget whose `role` lists fallbacks (such as `role="combobox button"`), or on a `menuitemradio` or `menuitemcheckbox`. The keys now reach the widget, as in Playwright.
