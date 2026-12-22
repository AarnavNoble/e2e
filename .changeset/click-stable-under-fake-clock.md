---
"@e2e-dev/web": patch
---

Fix `click()`, `hover()`, and `tap()` on Chromium acting on an element that a `requestAnimationFrame` animation still moves while an installed `context.clock` runs. They now wait for it to stop moving, as they do without the clock and as Playwright does.
