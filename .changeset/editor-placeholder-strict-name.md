---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix strict `getByRole()` naming a `contenteditable` textbox by its `placeholder` attribute in Chromium and Electron. `getByRole('textbox', { name, exact: true })` now finds such an editor only by its `aria-label`, `aria-labelledby`, or `title`, as in Playwright. The agent's observation still shows the placeholder as its name.
