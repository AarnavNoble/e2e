---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `toHaveAccessibleName()` reading an `aria-placeholder`, a `data-placeholder`, or a rich-text editor's `placeholder` as a field's name. Such a field with no label now has the empty name Playwright reads, while a native `<input placeholder>` keeps its placeholder name. The agent's observation still shows the placeholder as its name.
