---
'@e2e-dev/bidi': patch
---

With two modal dialogs open on a `bidi()` target, the agent's observation lists only the one shown last, as on `@e2e-dev/web`. Before, when focus was outside both dialogs, it listed the page as if no modal was open, buttons behind the dialogs included.
