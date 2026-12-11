---
'@e2e-dev/core': patch
'e2e': patch
---

The test's own `context` holds the `test.extend()` overrides of `app`, `screen`, and `agent`, so `context.app === app` holds with an override too, and a call through `context.app` runs it. Code that names `context` sets those overrides up as if it named them. A fixture that names `context` gets no override that needs it, so it can wrap a member of `context` that an `app` override uses. A context `context.create()` makes keeps its own fixtures.
