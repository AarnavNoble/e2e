---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `isChecked()` throwing `ACTION_FAILED` on an element inside a `role="checkbox"`, `radio`, or `switch` button that has no `aria-checked` yet. It now returns `false`, as Playwright does, and `toBeChecked()` reports the button as unchecked.
