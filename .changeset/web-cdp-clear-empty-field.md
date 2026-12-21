---
'@e2e-dev/web': patch
---

Fix `locator.clear()` and `locator.fill('')` on Chromium sending no Delete to a field that is already empty, so recipient and tag editors that remove the last chip on Delete kept it.
