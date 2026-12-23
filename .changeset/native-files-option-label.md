---
"@e2e-dev/web": patch
---

Fix `setInputFiles()` on Chromium succeeding without setting the files when the page overrides `files` on the input, such as a customized built-in `<input is="...">`. Also fix `selectOption({ label })` on Chromium matching the `label` the page overrides on an option instead of its native label. Both now use the native accessors, as Playwright does.
