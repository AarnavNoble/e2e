---
'@e2e-dev/mobile': patch
---

Fix `scrollUntilVisible()` and `scrollIntoView()` on Android sometimes leaving an element that only peeks in at the bottom of a list where it is. They now drag it toward the middle, as they do on iOS.
