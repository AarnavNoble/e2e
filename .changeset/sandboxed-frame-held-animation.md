---
"@e2e-dev/web": patch
---

Fix `click()` and other actions on Chromium failing with "it is still moving" on an element in a sandboxed iframe without `allow-scripts` when a repeating CSS animation holds the element still between short moves. They now act on it while it stands still, as Playwright does.
