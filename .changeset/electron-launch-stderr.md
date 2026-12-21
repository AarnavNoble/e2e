---
'@e2e-dev/electron': patch
---

Fix `app.open()` sometimes omitting the last line of stderr when an Electron app quits during startup.
