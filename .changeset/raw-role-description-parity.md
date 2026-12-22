---
'@e2e-dev/web': patch
---

Fix the `description` filter of the `role=` selector in `screen.locator()` on Chromium for form help text. An empty `aria-describedby` target no longer falls back to `title`, a repeated id is read once, a progressbar is read by its text, and a closed `<details>` gives only its summary, as in Playwright.
