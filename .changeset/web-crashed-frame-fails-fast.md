---
"@e2e-dev/web": patch
---

Fix locator calls through `frameLocator()` into a crashed out-of-process iframe on Chromium waiting out their full timeout and then failing with a timeout or not-found error. Actions, reads, `count()`, and assertions in that frame now fail at once with `ENGINE_FAILURE` "the frame ... crashed" until the frame or the page loads a new document.
