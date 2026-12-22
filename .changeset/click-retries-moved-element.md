---
"@e2e-dev/web": patch
---

Fix `click()` and `tap()` on Chromium clicking a different element when the one it found moved as the pointer reached it, such as `getByRole('button').first()` in a list that re-sorts on hover. The click now retries on the same element at its new place, as Playwright does, and locates it again only when the app removed it.
