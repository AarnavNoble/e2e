---
'@e2e-dev/web': patch
---

Fix `count()`, `isVisible()`, and assertions that accept zero matches, such as `toBeHidden()` and `toHaveCount(0)`, reading a `frameLocator()` iframe as empty on Chromium while it still loads its first document. They now wait for that document, as on Playwright.
