---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `toHaveAccessibleName()` reading the full name of an element hidden from the accessibility tree, such as a button under `aria-hidden="true"` or inside a `hidden` container. It now reads the empty name Playwright reads, so a name check catches an app shell left `aria-hidden` behind a closed drawer.
