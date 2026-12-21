---
'@e2e-dev/web': patch
---

Fix `screen.back()` and `screen.forward()` on Chromium returning before `load` when they move between entries of the same document, such as one `history.pushState()` added. They now wait for `load`, as documented and as on Playwright. `screen.navigate()` to a fragment of the current page waits for its `waitUntil` event the same way.
