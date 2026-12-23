---
"@e2e-dev/dom": patch
"@e2e-dev/electron": patch
"@e2e-dev/web": patch
---

Fix `toHaveAccessibleName` reading an empty name when the page defines its own `checkVisibility()` method on the element and it returns `false`, such as on a custom switch. The name read now uses the browser's own visibility check, as Playwright does.
