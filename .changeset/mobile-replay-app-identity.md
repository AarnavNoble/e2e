---
'@e2e-dev/mobile': patch
---

Fix cached `agent.act()` steps missing with `wrong-context` when a build's bundle id differs from the recorded one. Set the same `appIdentity` on the target or in `launch(engine, { appIdentity })` to replay recordings across build flavors such as `com.example.app.dev` and `com.example.app.pr123`. Existing mobile recordings miss once and record again.
