---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole('region')` and `getByRole('form')` skipping a `<section>` or `<form>` whose `aria-label` is blank (`aria-label=""`) on Chromium and Electron. As in Playwright, an `aria-label` or `aria-labelledby` attribute now gives it the landmark role even when its value is empty.
