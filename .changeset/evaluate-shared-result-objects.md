---
'@e2e-dev/web': patch
---

Fix `screen.evaluate()` copying an object its result reaches more than once, so `s.selected === s.items[0]` was `false` and a store whose snapshots share data could take seconds to return or time out. The result now has one object for each object the page returned, as in Playwright.

A result that would hold more than 268,435,456 values, counting a shared object at each place it appears, now fails with `INVALID_ARGUMENT`. Such a result could not be returned before either.
