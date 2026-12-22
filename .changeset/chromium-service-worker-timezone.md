---
'@e2e-dev/web': patch
---

Fix `web({ browser: 'chromium', timezoneId })` not applying to a service worker that runs in a different renderer process from the page, for example when only the page is cross-origin isolated. The service worker now reads the configured time zone instead of the host's.
