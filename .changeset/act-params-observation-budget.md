---
'@e2e-dev/core': patch
---

`agent.act` cuts a dense screen by the size of the step's `params` as well as its instruction, since the opening message carries both every turn. A step with large params no longer sends a request past `maxInputTokens`.
