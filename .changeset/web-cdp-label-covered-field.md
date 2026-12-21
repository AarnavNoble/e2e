---
'@e2e-dev/web': patch
---

Fix `click()`, `hover()`, and the other pointer actions on Chromium succeeding on a text field or other control that its own `<label>` covers, while the pointer events went to the label. They now wait and fail with `ACTION_FAILED` as in Firefox, WebKit, and Playwright. A checkbox or radio hidden under its own label is still clicked through that label.
