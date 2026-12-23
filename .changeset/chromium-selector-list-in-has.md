---
'@e2e-dev/web': patch
---

Fix a CSS selector list without spaces, such as `a,button`, inside a `has` filter ordering its matches differently on Chromium when some sit inside an open shadow root, so `last()` there picked a different element than outside the filter. It now keeps document order, as `a, button` and Playwright do.
