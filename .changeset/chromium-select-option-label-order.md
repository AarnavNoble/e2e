---
"@e2e-dev/web": patch
---

Fix `selectOption({ label })` on Chromium picking a later option with the exact label over an earlier option whose label matches after whitespace normalization, such as `Main&nbsp;Street` for `'Main Street'`. It now selects the first matching option in document order, as on Firefox and WebKit.
