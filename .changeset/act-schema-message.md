---
'@e2e-dev/core': patch
---

`agent.act` with a `schema` option now fails with a message that points to `agent.extract` for structured output. A third argument to `agent.act` is ignored like any other extra argument, instead of failing as the pre-0.8 call shape.
