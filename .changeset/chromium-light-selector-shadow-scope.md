---
'@e2e-dev/web': patch
---

Fix `css:light=` and `:light()` selectors finding nothing on Chromium when scoped with `within` or `filter({ has })` under an element inside an open shadow root. They now search from that element, as Playwright does.
