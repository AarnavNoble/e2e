---
'@e2e-dev/web': patch
---

Fix `check()` and `uncheck()` on a native `<option>` with `aria-checked` failing with `ACTION_FAILED` ("Not a checkbox or radio button"). The option's implicit `option` role now counts, so the action clicks it and waits for `aria-checked` to change, as in Playwright.
