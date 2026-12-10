---
'@e2e-dev/core': patch
---

An agent's `press` with no target no longer tells the model it pressed "on the focused field": it now reads `Pressed <key>.` when it goes through and `press <key> failed: ...` when it fails. A key with no target goes to whatever has focus, which may be no field, or no window at all.
