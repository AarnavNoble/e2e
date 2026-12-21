---
'@e2e-dev/web': patch
---

Fix a locator scoped to a shadow host on Chromium, such as `screen.locator('button', { within: screen.locator('x-drawer') })` or `x-drawer >> button`, listing the shadow matches of slotted components before the host's own shadow matches, so `first()` picked the wrong element. Matches now follow Playwright's order.
