---
'@e2e-dev/electron': patch
---

Fix `swipe()` on `electron({ touchscreen: true })` sometimes scrolling a few pixels short of its `distance` when the page did not keep scrolling after the finger lifted.
