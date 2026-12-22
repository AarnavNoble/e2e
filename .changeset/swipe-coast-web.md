---
'@e2e-dev/web': patch
---

Fix touch `swipe()` and `screen.swipe()`, between two points too, coasting too far or not at all when a busy machine sends the moves late. This applies to Chromium browsers launched locally, not ones attached with `connect` or a provider.
