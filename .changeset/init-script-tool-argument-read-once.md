---
"@e2e-dev/web": patch
---

Fix `context.addInitScript()` and `screen.webMcp.callTool()` reading each property of their argument twice, so a getter ran twice and the page received a different value than the one checked.
