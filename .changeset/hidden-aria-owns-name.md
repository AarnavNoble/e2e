---
'@e2e-dev/dom': patch
'@e2e-dev/electron': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` and `toHaveAccessibleName()` adding the text of an `aria-owns` target to a name when the target sits inside a hidden container. A tab with `aria-owns` that points to a badge in a `hidden` portal is now named "Events", not "Events10", as in Playwright.
