---
"@e2e-dev/web": patch
---

Fix Chromium finding no `<template>`, `<style>`, `<script>`, or other unrendered element for a scope-relative selector run `{ within }` a locator that is not a selector, such as `getByTestId()` or `getByRole()`. `screen.locator(':scope > template', { within: screen.getByTestId('products') })` now matches the same elements as Playwright's `getByTestId('products').locator(':scope > template')`, so `count()` and `toBeAttached()` agree with Playwright.
