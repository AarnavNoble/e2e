---
'@e2e-dev/web': patch
---

Fix Chromium `screen.locator()` keeping a CSS line continuation (a backslash followed by a newline) in a quoted `:has-text()`, `:text-is()`, `:text()`, or `:text-matches()` argument. The backslash and the newline are now removed, so `article:has-text("Inv\<newline>oice 18")` matches `<article>Invoice 18</article>`, as in Playwright.
