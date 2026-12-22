---
'@e2e-dev/web': patch
---

Fix `fill()` and `clear()` failing at once on a disabled `<input>` of a type that cannot be filled, such as a loading placeholder `<input type="button">`, on Chromium. They now wait for the element to be visible and enabled before they reject its type, as Playwright does, so a placeholder the app replaces with a text field gets filled.
