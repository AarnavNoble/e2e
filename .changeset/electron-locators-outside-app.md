---
'e2e': patch
'@e2e-dev/electron': patch
---

Fix the session `locate` tool returning nodes from an Electron window that navigated to a local file outside the app's directory. It now fails with `POLICY_DENIED`.
