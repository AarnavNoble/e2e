---
'@e2e-dev/web': patch
---

Fix `filter({ has })` on Chromium matching nothing when the `has` locator starts with a `:scope` selector and continues, as in `locator('article').filter({ has: locator(':scope > .actions').getByRole('button') })`. The `:scope` now refers to each filtered element, as in Playwright.
