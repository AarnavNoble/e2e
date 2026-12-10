---
'@e2e-dev/core': minor
'e2e': minor
---

**Breaking:** A process that loads two versions of `@e2e-dev/core` now fails as the second one loads, with `INVALID_CONFIG` naming both versions and where each is installed: a global `e2e` running a project that installs another version, say, or an engine that brought its own `@e2e-dev/core`. Install one version of `e2e` and `@e2e-dev/core` and run the project's own `e2e`. Two copies of one version still share a process.
