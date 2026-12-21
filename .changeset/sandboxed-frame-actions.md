---
"@e2e-dev/web": patch
---

Fix Chromium `click()`, `check()`, `hover()`, `fill()`, `scrollTo()`, touch `swipe()`, and other actions timing out on a control in an `<iframe sandbox>` that does not allow scripts.
