---
'@e2e-dev/web': patch
---

Fix `getByRole()` inside a `frameLocator()` on Chromium matching nothing when the `<iframe>` or one of its ancestors has `aria-hidden="true"`. As in Playwright, `aria-hidden` in the parent document no longer hides the frame's own content from role queries.
