---
"@e2e-dev/web": patch
---

Fix `context.addInitScript()` and `screen.evaluate()` calling a function with no arguments when no argument is given. The function now gets one `undefined` argument, as in Playwright, so `arguments.length` and rest parameters see it.
