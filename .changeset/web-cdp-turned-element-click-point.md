---
'@e2e-dev/web': patch
---

Fix `click()`, `tap()`, `hover()`, and other pointer actions on Chromium aiming at the centre of the bounding box of an element drawn under a perspective 3D transform, or of a rotated element partly outside the viewport. They now aim at the middle of the element's visible shape, as Playwright does, so they reach the same child.
