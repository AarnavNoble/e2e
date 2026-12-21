---
'@e2e-dev/electron': patch
---

Fix `electron({ touchscreen: true })` taps that could land on what was under an element before its transition started.
