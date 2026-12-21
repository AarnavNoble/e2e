---
'@e2e-dev/web': patch
---

Fix `app.logs` on Chromium adding `, …` to a logged object with more than 5 properties or an array with more than 100 items. The text now lists the kept properties only, as Playwright's `ConsoleMessage.text()` does.
