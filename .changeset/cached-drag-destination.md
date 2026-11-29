---
'@e2e-dev/core': patch
---

Cached taps, hovers, and drags at a point recorded inside a control wait until the point lands inside that control on screen, so a drag waits for a late or hidden drop target, and a drag whose point alone tells an end apart from same-named controls stops if one of them leaves the visible area meanwhile.
