---
'@e2e-dev/web': patch
---

Fix Chromium `screen.locator()` not decoding CSS hex escapes in a quoted `:text-is()`, `:has-text()`, `:text()`, or `:text-matches()` argument. A selector built with `CSS.escape()`, such as `td:text-is("\32 026-12-03")`, now matches the `2026-12-03` cell, as in Playwright.
