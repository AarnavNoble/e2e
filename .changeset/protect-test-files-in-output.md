---
'e2e': patch
---

Fix `e2e run` deleting test files matched by a broad `tests` glob such as `**/*.e2e.ts`. Before cleanup, the run stops with `INVALID_CONFIG` if `results/`, `sessions/`, or `videos/` under `output` or `--output` contains a matching test or links to the project root or outside it.
