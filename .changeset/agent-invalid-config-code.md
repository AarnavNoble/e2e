---
'e2e': patch
'@e2e-dev/core': patch
---

Fix agent steps reporting `POLICY_DENIED` instead of `INVALID_CONFIG` for a setting that isn't valid, such as an `effort` or `model` the coding agent doesn't offer.

`AgentErrorCode` now includes `INVALID_CONFIG`. The exit code stays 2.
