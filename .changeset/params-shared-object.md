---
'@e2e-dev/core': patch
---

`agent.act`, `agent.assert`, and `agent.waitFor` accept params that hold the same object under two keys, such as one address for `billing` and `shipping`. They used to fail with `INVALID_ARGUMENT: params contains a cycle`; only params that contain themselves are refused now.
