---
'e2e': patch
'@e2e-dev/core': patch
---

Fix Chromium and Electron actions sometimes failing with only `operation timed out` when an element stays disabled, keeps moving, or never becomes ready. The `ACTION_FAILED` error now includes the last reason the element was not ready.
