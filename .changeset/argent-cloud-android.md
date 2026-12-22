---
'@e2e-dev/argent-cloud': patch
---

Add Android emulators to `argent()`: use it as the `device` of an Android target, with an APK as `appPath`.

```ts
mobile({ platform: 'android', device: argent({ device: 'pixel_tablet', apiLevel: 36 }) })
```

Android targets need `adb` from Android SDK Platform-Tools. `device` takes an Argent Cloud preset id, and the new `apiLevel` option picks the Android version. See the [Argent Cloud guide](https://e2e.com/docs/integrations/argent).
