---
'@e2e-dev/web': patch
---

Fix `app.logs` on Chromium printing the non-index properties of a logged array-like value as extra items, for example the `index` and `input` of a `match()` result or the `value` of a `classList`. The text now lists only the indexed items, as Playwright's `ConsoleMessage.text()` does.
