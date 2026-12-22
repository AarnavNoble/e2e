---
"@e2e-dev/web": patch
---

Fix `press()` and `focus()` on Chromium moving focus off the focused field when the target is an SVG element that cannot take focus, such as `<g role="button">` without `tabindex`. Focus and the pressed key now stay on the field, as in Playwright.
