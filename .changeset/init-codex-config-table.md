---
'e2e': patch
---

Fix `e2e init` registering the Codex MCP server inside the wrong table when `.codex/config.toml` opens with a table header such as `[mcp_servers.figma]` or `[profiles.fast]`. Codex then had no `e2e` server, and a second `e2e init` failed on the duplicated keys.
