---
'@e2e-dev/web': patch
---

Fix a Chromium CSS selector with `:scope` inside `:nth-child(... of ...)` matching nothing under a scope. `locator(':nth-child(1 of :scope > a)', { within: locator('nav') })` now finds the first direct link of the `<nav>`, as in Playwright, because the nested `:scope` refers to the scope element.
