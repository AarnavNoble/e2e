---
'@e2e-dev/core': patch
---

The agent loop warns about three failed actions in a row for each new streak of failures. When a step's earlier streak had been warned at three, a streak after a success read the same ("the last 3 actions failed in a row") and its warning was skipped until a fourth failure.
