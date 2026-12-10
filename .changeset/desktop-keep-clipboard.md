---
'@e2e-dev/desktop': patch
---

On macOS, a desktop session's Copy or Cut shortcut no longer replaces the user's clipboard. Before `press` sends `ControlOrMeta+c` or `ControlOrMeta+x`, the engine saves every item on the general pasteboard with each of its types, and puts them back when the test or `e2e mcp` session ends, before the app quits. It puts nothing back when something other than a session's shortcut wrote the clipboard last, so a copy the user made during the session stays. Sessions in one process share what was saved, and it goes back when the last of the sessions that copied ends. The engine waits up to a second for the app's copy, so a copy the app makes later stays. The saved items stay in memory and are never logged or reported. A Copy menu item or a button in the app that copies is not covered, and on Windows a copy still replaces the clipboard. [Clipboard](https://e2e.com/docs/reference/desktop#clipboard)
