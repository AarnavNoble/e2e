---
'@e2e-dev/web': patch
---

Fix `screen.webMcp.listTools()` and `screen.webMcp.callTool()` on Chromium seeing tools that only a frame inside the page registered. Both now cover only the tab's main frame, as documented, and calling a frame's tool fails with `ACTION_FAILED`.
