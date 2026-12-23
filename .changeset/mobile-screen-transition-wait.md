---
'@e2e-dev/mobile': patch
---

Fix test actions on mobile firing during a screen transition when the target control stays in the same place. Control actions now wait out `transition` when the screen changes, and on Android the first control action after `app.open()` or `screen.navigate()` waits up to about 2 seconds for the screen to stop moving.
