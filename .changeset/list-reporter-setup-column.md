---
'e2e': patch
---

Update the `list`, `line`, and `dot` reporters to print setup steps and notices in one column, labeled `service`, `filter`, `prepare`, `info`, or `warn`, with a blank line before the tests.

```text
 service app  listening at http://127.0.0.1:51910/
 service app  ready 46ms
 service postgres  seeding
 service postgres  ready 0ms

   ✓ |web| tests/a.e2e.ts > passes 5ms
 ✓ |web| tests/a.e2e.ts (1 test) 5ms
```

A filter that fails or times out now always gets a row, even when it printed nothing before.
