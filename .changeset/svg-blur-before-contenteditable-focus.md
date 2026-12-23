---
"@e2e-dev/web": patch
---

Fix `focus()` on a contenteditable on Chromium not blurring a focused SVG or MathML element first, so that element's `focusout` reported the editor as `relatedTarget`. The element is now blurred first and `relatedTarget` is `null`, as in Playwright.
