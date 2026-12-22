---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole('table', { name })` and `role=table[name=...]` on Chromium so a `<table>` without a `<caption>` takes its name from its `summary` attribute, as in Playwright.
