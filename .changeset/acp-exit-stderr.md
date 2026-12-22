---
'@e2e-dev/acp': patch
---

Fix a step on an ACP agent that exits while starting or mid-step failing with `ACP connection closed` instead of the agent's exit code and last stderr line.
