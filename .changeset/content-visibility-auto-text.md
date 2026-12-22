---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
"@e2e-dev/electron": patch
---

Fix `textContent()`, `toHaveText()`, and `toContainText()` reading `""` for an element in a `content-visibility: auto` row below the fold, such as a button in a long inbox list, and leaving those rows out of the list's own text. They now read the rows' text, as Playwright does.
