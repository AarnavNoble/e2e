---
"@e2e-dev/web": patch
---

Fix `check()` and `uncheck()` failing with "Not a checkbox or radio button" on a native checkbox or radio whose page code overrides `type`, such as a customized built-in `<input is="..." type="checkbox">` switch. They now read the native input type, as Playwright does.
