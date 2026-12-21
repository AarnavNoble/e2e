---
"@e2e-dev/web": patch
---

Fix `click()`, `hover()`, and `tap()` on Chromium scrolling the page for an item in an open popover or modal dialog whose DOM parent has `overflow: hidden`, which closed menus that hide on scroll. An element in the top layer is no longer treated as clipped by its DOM parents, as in Playwright.
