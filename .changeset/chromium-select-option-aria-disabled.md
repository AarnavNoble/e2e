---
"@e2e-dev/web": patch
---

Fix `selectOption()` on Chromium selecting an option marked `aria-disabled="true"`. It now waits for the option to become enabled and fails on timeout, as on Firefox and WebKit.
