---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix exact `getByLabel()` missing a field whose `<label>` holds an `<img alt>`, an `aria-hidden` marker, or hidden text, such as `getByLabel('Email *')` for `Email <span aria-hidden="true">*</span>`. A `<label>` or `aria-labelledby` target now matches by its text content, as Playwright's `getByLabel` reads it, and still by the text it shows.
