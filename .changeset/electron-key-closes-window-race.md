---
'@e2e-dev/electron': patch
---

Fix `keyboard.press()` sometimes failing with `ACTION_FAILED` when the key closes its own window right after the window finished loading.
