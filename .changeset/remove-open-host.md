---
'@e2e-dev/core': minor
'e2e': minor
---

**Breaking:** Removed `openHost` and its types (`E2EHost`, `E2ESession`, `OpenHostOptions`, `OpenSessionOptions`, `StepRecord`) from `e2e/runner`. Use `launch()` from `@e2e-dev/core` and `createAgent()` from `@e2e-dev/core/agent` to drive e2e engines and agents from Playwright Test, Vitest, or another test runner; see the `@e2e-dev/core` guide for worker and test fixture examples.

A `launch()` session from `@e2e-dev/core` no longer ends after 2147483647 ms (24.9 days): it has no session deadline, and `launch({ timeout })` bounds each operation.

An agent call's `timeout` above 2147483647 ms is now refused with `INVALID_ARGUMENT`, as an action's is.
