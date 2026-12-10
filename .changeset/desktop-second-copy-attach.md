---
'@e2e-dev/desktop': patch
---

A fresh launch of a macOS app that always runs, such as Finder, which macOS refuses with `Launchd job spawn failed`, now fails with a message that names the running copy and says to attach to it with `desktop({ attach: true })` from an `e2e mcp` session.
