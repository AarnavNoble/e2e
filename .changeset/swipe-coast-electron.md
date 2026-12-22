---
'@e2e-dev/electron': patch
---

Fix touch `swipe()` and `screen.swipe()`, between two points too, coasting too far or not at all when a busy machine sends the moves late. Apps on an Electron version with Chromium 150 or older keep the old behavior.
