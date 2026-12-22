---
'@e2e-dev/web': patch
---

Fix Chromium `screen.locator()` with `:text-is()` or `text="..."` matching a shadow host by the text placed directly in its open shadow root. `text="$20"` no longer matches a `<bank-amount>` host whose shadow root holds `$20`, so it finds only the `$20` cell and does not fail with a strict mode error, as in Playwright.
