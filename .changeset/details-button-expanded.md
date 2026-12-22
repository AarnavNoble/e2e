---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole('button', { expanded: true })` not finding an open `<details role="button">`. A `<details>` element now takes its expanded state from its `open` attribute, as Playwright does.
