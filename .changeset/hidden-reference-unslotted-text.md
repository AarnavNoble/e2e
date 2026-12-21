---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` skipping the text of a hidden `aria-labelledby` target that has an open shadow root but does not slot that text. A button labelled by a hidden tooltip host that holds "Copy link" is now named "Copy link", as in Playwright.
