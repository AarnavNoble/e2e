---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `boundingBox()` measuring the original points of an SVG `<polyline>` or `<polygon>` with `vector-effect="non-scaling-stroke"` whose `points` an SVG animation such as `<set>` changes. It now measures the points the shape currently draws, as Playwright does.
