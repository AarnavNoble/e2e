---
'e2e': patch
---

Fix `e2e run <file>` and `e2e list <file>` failing with `COLLECTION_ERROR` when a file the run did not name pins an agent or a target the config does not define. That file is now skipped with a notice, as one that fails to import is, and the named tests run.
