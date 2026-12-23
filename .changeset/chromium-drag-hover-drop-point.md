---
'@e2e-dev/web': patch
---

Fix `:hover` staying at the drag source after `dragTo()` on Chromium when the page re-renders on drop. The pointer now hovers the drop point, as in Playwright, so the row dropped into a re-rendered list shows its hover state.
