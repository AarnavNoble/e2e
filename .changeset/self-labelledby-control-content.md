---
"@e2e-dev/dom": patch
"@e2e-dev/web": patch
---

Fix `getByRole()` on Chromium dropping a control's own text from its name when its `aria-labelledby` lists a `<label>` for it and the control itself. `<label id="org" for="picker">Organization</label><button role="combobox" id="picker" aria-labelledby="org picker">Acme</button>` is now named `Organization Acme`, as Playwright names it.
