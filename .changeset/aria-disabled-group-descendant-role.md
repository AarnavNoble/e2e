---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `isEnabled()`, `toBeDisabled`, `toBeEditable`, and `fill()` inside an ancestor with `aria-disabled="true"`, such as a locked `role="group"`. A `contenteditable` editor there no longer reads as disabled, and an image-map `<area href>` link and a `<datalist>` now read as disabled, as in Playwright.
