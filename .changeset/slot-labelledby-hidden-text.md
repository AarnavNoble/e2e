---
"@e2e-dev/web": patch
---

Fix a `role=` selector on Chromium keeping `aria-hidden` text in a name read through `aria-labelledby` from a `<slot>` that has assigned content, such as a required-field asterisk, so `role=textbox[name="Guest"]` found nothing. It now finds the field, as in Playwright.
