---
'@e2e-dev/web': patch
---

Fix a `:is()` or `:where()` selector that mixes a `:scope` branch with a plain one, such as `:is(:scope > .fee, li)`, matching the `within` element itself on Chromium. Only the `:scope` branch can match that element now, as in Playwright.
