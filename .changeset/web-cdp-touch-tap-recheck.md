---
'@e2e-dev/web': patch
---

Fix `tap()`, `doubleTap()`, `check()`, and `uncheck()` with `web({ touchscreen: true })` on Chromium pressing another element when the page moved it under the touch point, as a live list that re-sorts does. If another element would get the touch, the touch is held back and the action locates its element again. If the page moves another element there after the touch reached the element and before the click, the click is held back and the action fails with `ACTION_FAILED`, so on a list that re-sorts every few frames some taps fail instead of pressing the wrong element.
