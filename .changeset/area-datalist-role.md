---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `toHaveRole('link')` on an image-map `<area href>` and `toHaveRole('listbox')` on a `<datalist>` failing with `no role`. Both now read the role Playwright reads.
