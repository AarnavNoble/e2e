---
'@e2e-dev/electron': patch
---

A gesture with `timeout: 0` in a `launch()` session from `@e2e-dev/core` no longer lets the next gesture start while it still holds a key or mouse button.
