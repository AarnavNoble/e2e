---
"@e2e-dev/web": patch
---

Fix `getByText()`, `filter({ hasText })`, and raw `text=` and `role=` selectors on Chromium reading a `value` getter that the page defines on an `<input type="button">`, `submit`, or `reset`, such as a customized built-in that returns an internal id. They now match the caption the button shows, as Playwright does.
