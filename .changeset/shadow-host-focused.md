---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `toBeFocused()` failing on a custom element whose shadow tree holds focus, such as a field that uses `delegatesFocus`. The host now counts as focused, as it matches `:focus` and Playwright's `toBeFocused()` passes on it.
