---
'@e2e-dev/browser-run': patch
---

Fix `browserRun()` leaving a Cloudflare browser running when a run is cancelled or another worker slot fails while Cloudflare is still starting it. The browser is now deleted once Cloudflare returns it, instead of billing until `keepAlive` ends it.
