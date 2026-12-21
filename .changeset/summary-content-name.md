---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `toHaveAccessibleName()` reading an empty name for a `<details>` `<summary>`. A summary now takes its name from its content, as in Playwright, and `screen.tree()` shows that name.
