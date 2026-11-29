---
'@e2e-dev/electron': patch
---

`toBeInViewport` measures a node as Chromium draws it: clipped by the ancestors that clip it (overflow, paint containment, `content-visibility`, the bounds of a `clip-path` shape, a CSS `clip`, an `overflow-clip-margin` from the box it names), at the scale a transform draws them, through the slots and parents the node is rendered in, and never by an ancestor of a box in the top layer. A fixed box is held by a transformed ancestor, as the browser holds it. A locator that matches the window itself is in the viewport and reads the root element's styles.
