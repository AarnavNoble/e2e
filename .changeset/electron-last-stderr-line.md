---
'@e2e-dev/electron': patch
---

Fix `app.open()` silently dropping an unfinished last stderr line from `APP_NOT_OPEN` when another process keeps the app's stderr open. The error now gives the length of that line, without its text.
