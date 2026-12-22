---
'e2e': patch
---

Fix `toMatchObject` and `toEqual` failing on `Map` values and `Set` entries whose unrelated `next` getter throws.
