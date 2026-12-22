---
"@e2e-dev/web": patch
---

Fix `context.addInitScript()` passing its argument through the page's `JSON.parse`, so an earlier init script that replaced `JSON.parse` changed the argument.
