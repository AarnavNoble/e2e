---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole()` leaving out CSS alternative text after a gradient, such as `content: radial-gradient(...) / "unread"` on a button's `::after`, on Chromium. The text after `/` is now part of the name, so `getByRole('button', { name: 'Support unread' })` finds the button, as in Playwright.
