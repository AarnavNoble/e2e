---
'e2e': patch
---

Fix a broken `agent.act` recording replaying on every run when the check that catches it is `expect.soft`.

A failed soft assertion now keeps a recording from being saved, and evicts a replayed one, the same way a failed `expect` does.
