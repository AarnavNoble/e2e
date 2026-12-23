---
'@e2e-dev/web': patch
---

Fix `navigate()` with `waitUntil: 'networkidle'` timing out on Chromium when the page's `load` event never fires, for example while an iframe document stays open after `document.open()`. It now resolves once the network is idle, as Playwright does.
