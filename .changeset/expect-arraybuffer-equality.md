---
'e2e': patch
---

Fix `toEqual` and matchers that follow its equality rules (`toMatchObject`, `toContainEqual`, `toHaveProperty`, the collection form of `toContain`, and `toThrow`) so `ArrayBuffer` and `DataView` values compare by their bytes. `toMatchObject` also no longer accepts `null` or another object for an expected buffer.
