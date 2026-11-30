---
'@e2e-dev/core': patch
---

Fix secret redaction of output the runner streams (what a test or config prints, and `e2e mcp`'s output) passing part or all of a secret through when the output already held a `<secret:name>` marker and a secret value starting with `>` matched across the end of it. Streamed output now redacts to exactly what the whole text would.
