---
'@e2e-dev/electron': patch
---

Fix `Cannot find module 'devtools-protocol/types/protocol-mapping.js'` when type-checking a project that imports `@e2e-dev/electron` with `skipLibCheck: false`.
