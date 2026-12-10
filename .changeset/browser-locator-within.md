---
'@e2e-dev/web': patch
'@e2e-dev/core': patch
'e2e': patch
'@e2e-dev/mobile': patch
'@e2e-dev/desktop': patch
---

`screen.locator(selector, { within })` runs a CSS or XPath selector inside another locator, as Playwright's `within.locator(selector)` does: `screen.locator('td.price', { within: row })`. `within` is any locator of the same screen and keeps its frame. Engines get the parts: a custom locator expression takes an optional `scope`, `resolveExpression` and the mobile engine answer it over the scope's descendants, and an engine member builds a locator on a test's locator with `customLocator(screen, expression, { within })`. A second argument to `screen.locator` that is not an options object now throws `INVALID_LOCATOR`, so `['td', '.price'].map(screen.locator)`, which passes the index, needs `map((selector) => screen.locator(selector))`. A frame's `locator()` now throws `INVALID_LOCATOR` for any second argument instead of dropping a `within`. `@e2e-dev/web` now needs `@e2e-dev/core` and `e2e` 0.27.0 or newer. [locator](https://e2e.com/docs/reference/web#locator)
