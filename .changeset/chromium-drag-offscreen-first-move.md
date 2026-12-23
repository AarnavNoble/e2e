---
'@e2e-dev/web': patch
---

Fix `dragTo()` on Chromium sending a short pointer move toward the unscrolled target before scrolling a target below the viewport into view. Pointer drags now move straight into the target and then to its center, so apps that pick a drag direction from the first move get the same result as in Playwright.
