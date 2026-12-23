---
'@e2e-dev/web': patch
---

Fix `screen.keyboard.press('++ArrowRight')` failing with `INVALID_ARGUMENT` in Chromium when a chord starts with a literal `+`. As in Playwright, a `+` at the start of a key name is the `+` key.
