---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole('banner')` and `getByRole('contentinfo')` on Chromium finding no `<header>` or `<footer>` inside a `<section>` or `<article>` with an explicit non-sectioning role, such as `<section role="tabpanel">`. The header and footer are now page landmarks there, as in Playwright and Chrome, and `screen.tree()` reports them the same way.
