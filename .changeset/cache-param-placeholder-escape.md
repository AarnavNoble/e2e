---
'@e2e-dev/core': patch
---

Replay cache placeholders now escape `|` in `unique()` parameter paths so a key like `x|slug` replays its own value instead of another parameter's encoded value; steps with a `unique()` value at or under a key containing `|` get a new cache key and record again on the next `read-write` run (running live under `--strict-cache` until re-recorded), while all other recordings keep their existing keys.
