---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

Fix `getByRole()` adding text that does not render to an accessible name in Chromium and Electron. Text inside a `content-visibility: hidden` element or the body of a closed `<details>` no longer joins a name, so a button reads `Appointments` and not `Appointments Loading` while its hidden loader is mounted, as in Playwright. The agent's observation shows these shorter names too.
