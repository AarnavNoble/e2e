---
'@e2e-dev/desktop': patch
---

`desktop({ attach: true })` on a macOS app that runs with no window open, such as Finder, sends it the reopen event that a click on its Dock icon sends, so the session opens on the window it shows. The app stays in the background, and the front app does not change. The event is sent only while the attached copy is the one copy of the app that runs; otherwise the session opens on an empty screen, as before.
