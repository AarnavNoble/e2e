---
'e2e': patch
---

Fix `server()` shutdown finishing before its process exits, which could leave its port in use.
