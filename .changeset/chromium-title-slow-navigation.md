---
'@e2e-dev/web': patch
---

Fix `screen.title()` on Chromium waiting for a navigation to a slow server, and timing out when the server answered after the action timeout. It now returns the loading title, such as `Loading https://example.com/report`, at once, as Playwright does.
