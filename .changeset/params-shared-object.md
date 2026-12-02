---
'@e2e-dev/core': patch
---

`agent.act`, `agent.assert`, and `agent.waitFor` accept params that hold the same object under two keys, such as one address for `billing` and `shipping`. They used to fail with `INVALID_ARGUMENT: agent.act params contains a cycle` (the prefix names the method); only params that contain themselves are refused now. A `unique()` inside a shared object gets one template per key with the same value, so, as with two `unique()` calls of the same value, that step is not recorded to the cache.
