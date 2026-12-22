---
'@e2e-dev/web': patch
---

Fix `screen.title()` on Chromium returning `''` inside a route handler that holds a page navigation. It now returns the loading title, such as `Loading https://example.com/report`, as Playwright does.
