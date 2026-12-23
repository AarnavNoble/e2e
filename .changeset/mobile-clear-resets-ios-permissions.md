---
'@e2e-dev/mobile': patch
---

Reset the app's permissions in `context.storage.clear()` on an iOS simulator, as on Android. The app asks again for a permission an earlier test granted or denied, unless `app.permissions` sets it. A local or Limrun iOS simulator keeps the notification permission, which `simctl` cannot reset. When the runtime cannot reset them, or Revyl declines the reset, the simulator keeps them all.
