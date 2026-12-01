---
'@e2e-dev/core': patch
---

A `unique()` value in a long row or label no longer breaks its replay. When the placeholder made a recorded field longer than 300 characters, the entry was saved but every later run read it as `invalid-entry` (and `--strict-cache` failed with `REPLAY_STALE`). When the 300-character cut fell inside the value, the next run's end check never matched. Run once in `read-write` mode to record those steps again.
