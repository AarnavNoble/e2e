---
'@e2e-dev/web': patch
---

Fix `route.fetch()` on Chromium returning the raw bytes as a successful response when the upstream body does not match its `content-encoding`. It now throws `failed to decompress '<encoding>' encoding`, as on Playwright and Firefox.
