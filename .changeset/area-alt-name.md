---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole('link', { name })` on Chromium naming an image-map `<area href>` by its `title` instead of its `alt` text. The link is now named by `alt` when it has one, as in Playwright.
