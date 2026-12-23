---
'@e2e-dev/electron': patch
---

Fix `check()` and `uncheck()` in Electron apps reversing a state the app set while the action waited for the control to become enabled, then failing with `ACTION_FAILED`. The state is now read again just before the click, so a box already in the wanted state is left alone.
