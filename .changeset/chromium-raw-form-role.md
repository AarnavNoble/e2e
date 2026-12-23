---
'@e2e-dev/web': patch
---

Fix Chromium `role=form` selectors that mistake unnamed forms for landmarks when form controls are named `ariaLabelledByElements`, and preserve their actual label references.
