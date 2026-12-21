---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix exact `getByLabel()` matching a field by its `<label>` when an `aria-label` names it, which made a page with a header `aria-label="Search"` box and a labelled member search fail with `LOCATOR_AMBIGUOUS`. A field now matches by its `aria-labelledby` text, else its `aria-label`, else its `<label>`, as Playwright's `getByLabel` reads it.
