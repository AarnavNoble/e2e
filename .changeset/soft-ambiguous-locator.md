---
'e2e': patch
---

Fix `expect.soft(locator)` throwing `LOCATOR_AMBIGUOUS` and stopping the test when the locator matches more than one node. The failure is now kept with the other soft failures and the body continues, as in Playwright.
