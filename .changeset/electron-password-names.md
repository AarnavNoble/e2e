---
'@e2e-dev/electron': patch
---

A name Chromium builds from a password field, for a cell or a button that holds one or an element `aria-labelledby` points at one, no longer carries the field's value as one bullet per character: the bullets are left out, so neither an observation nor a role locator reads how long the secret is. A name the page wrote with `aria-label` is kept as written.
