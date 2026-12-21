---
'@e2e-dev/web': patch
---

Fix `web({ userAgent })` on Chromium making the page report a mobile device when the agent string contains `Mobile`. `navigator.userAgentData.mobile` now stays `false` and `Sec-CH-UA-Mobile` stays `?0`, as on Playwright.
