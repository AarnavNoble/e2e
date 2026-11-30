---
'@e2e-dev/core': patch
'e2e': patch
'@e2e-dev/mobile': patch
'@e2e-dev/web': patch
'@e2e-dev/desktop': patch
'@e2e-dev/electron': patch
---

`app.open(path, { relaunch: true })` now opens a path in a freshly launched app on web and on device targets with `app.linkBase`, though some device setups refuse it. Engine authors can opt in for devices by declaring the `linkRelaunch` capability, so `EngineSession.openLink` gets `{ relaunch: true }` as a new third argument. See [app.open](https://e2e.com/docs/reference/app#open).
