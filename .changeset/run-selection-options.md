---
'e2e': patch
---

`run()` from `e2e/runner` takes every selection option `list()` takes. `targets`, `tags`, `tagMode`, `excludeTags`, `grep`, `grepInvert`, `lastFailed`, `shard`, `passWithNoTests`, and `output` work as the matching `e2e run` flags, and `env` is the environment the run resolves against.
