---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole()` giving an empty name to a button whose icon sets CSS `content: url(...) / "Dismiss"` on the element itself. The alternative text after `/` now names the element on Chromium, so `getByRole('button', { name: 'Dismiss' })` finds it, as in Playwright.
