---
'@e2e-dev/web': patch
---

Fix a CSS selector wrapped in a single-selector `:is()` or `:where()` returning its matches in a different order on Chromium when some sit inside an open shadow root, so `first()` picked a different element. `:is(.seat)` now orders matches like `.seat`, as Playwright does.
