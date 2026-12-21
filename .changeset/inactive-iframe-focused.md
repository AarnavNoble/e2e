---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `toBeFocused()` passing on an element in an iframe, such as the body of an iframe rich-text editor, while focus is in another document. An element now counts as focused only when its document has focus, as in Playwright.
