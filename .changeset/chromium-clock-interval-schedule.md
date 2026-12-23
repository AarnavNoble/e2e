---
'@e2e-dev/web': patch
---

Fix a `setInterval` on Chromium's running fake clock falling behind its schedule after each late wake-up, which lost the last tick before a timeout due at the same time. Interval ticks now stay on their original schedule, as in Playwright.
