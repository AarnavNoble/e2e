---
'e2e': minor
---

**Breaking:** Rename `configDigest` in `report.json` and `ctrf.json`.

#### Migration

```diff
- report.run.project.configDigest
+ report.run.project.digest
- report.run.merge.shards[0].configDigest
+ report.run.merge.shards[0].projectDigest
- ctrf.extra['e2e-inc.e2e'].configDigest
+ ctrf.extra['e2e-inc.e2e'].projectDigest
```

`e2e merge-reports` rejects reports from older versions. What goes into the digest can change in any release, so don't rely on it in scripts.

See [`e2e merge-reports`](https://e2e.com/docs/reference/cli#e2e-merge-reports).
