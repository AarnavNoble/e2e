---
'@e2e-dev/web': patch
---

Fix `app.logs` on Chromium recording a getter property of a logged object as `accessor`, for example `{qty: 10, value: accessor}`. The property now shows as `undefined`, as in Playwright's console message text.
