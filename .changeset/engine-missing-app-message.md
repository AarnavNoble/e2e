---
'@e2e-dev/web': patch
'@e2e-dev/mobile': patch
'@e2e-dev/desktop': patch
'@e2e-dev/electron': patch
---

Fix the `INVALID_CONFIG` message from `web()`, `mobile()`, `desktop()`, and `electron()` to show where `app` belongs when it is missing. It now includes an example, tells you to move `app` into the engine call if `app` is set in the target, and shows how to move `app.command` and `app.readyUrl` into `services`.
