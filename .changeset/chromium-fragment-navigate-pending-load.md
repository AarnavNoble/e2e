---
'@e2e-dev/web': patch
---

Fix `screen.navigate()` to a `#fragment` of the current page on Chromium returning before the page reached the fragment when the app had another navigation pending, so `screen.url()` right after it read the old URL.
