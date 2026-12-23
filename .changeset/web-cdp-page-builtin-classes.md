---
'@e2e-dev/web': patch
---

Fix every locator call, `screen.swipe()`, and screenshots failing on Chromium when the page declares a top-level class named after a JavaScript or DOM built-in, such as `Set`, `Map`, `Element`, or `Symbol`. Locators failed with `EVALUATE_FAILED` ("the page deleted or replaced a JavaScript built-in") and screenshots were withheld; they now work as they do with Playwright.
