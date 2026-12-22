---
"@e2e-dev/electron": patch
---

Fix `screen.back()` sometimes returning before a cross-site frame went back, so a read right after it could still see the frame's later page.
