---
"@e2e-dev/web": patch
---

Fix Chromium leaving `<style>`, `<script>`, `<template>`, `<link>`, and `<meta>` elements out of `count()`, `all()`, `toHaveCount()`, and other list reads of a selector run with `{ within }` a selector locator, while `nth()` counted them. `screen.locator(':scope > *', { within: list })` now matches the same children as Playwright's `list.locator(':scope > *')`.
