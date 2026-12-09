---
'e2e': minor
---

**Breaking:** `--artifacts <dir>` on `e2e run` and `e2e explore` is gone and fails as an unknown option. It was already refused: pass `--output <dir>` instead, which holds the report and puts per-test artifacts under `<dir>/results/`. `--artifacts out/artifacts` becomes `--output out`; a directory whose parent is the project root or outside it becomes `--output .e2e`.

`e2e mcp --headless` is deprecated. It has done nothing since 0.18, as sessions are headless by default, and now prints a warning to stderr. Remove it from your MCP client config; it is removed no earlier than April 1, 2027.
