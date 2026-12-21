---
'@e2e-dev/web': patch
---

Fix `frameLocator()` on Chromium reading a selector that matches a non-iframe element, such as a placeholder `<div>`, as a missing frame. It now fails at once with `INVALID_LOCATOR`, as Playwright does, so `count()` no longer returns `0` and `toHaveCount(0)` no longer passes.
