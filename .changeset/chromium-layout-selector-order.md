---
'@e2e-dev/web': patch
---

Fix layout selectors on Chromium ordering matches differently from Playwright when a selector combines two layout pseudo-classes or nests one in `:is()`, so `first()` picked a different element. `button:below(#front):above(#exit)` now orders by the last layout condition, and `:is(button:above(#exit))` keeps its layout order.
