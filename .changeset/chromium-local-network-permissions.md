---
'@e2e-dev/web': patch
---

Fix `app.permissions: { 'local-network-access': 'grant' }` on Chromium leaving the `local-network` and `loopback-network` permissions denied. It now grants all three, as Playwright does, and still grants `local-network-access` alone on an older Chromium that has no other names.
