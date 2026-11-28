---
'@e2e-dev/electron': patch
---

Keys and mouse buttons held with `electron.keyboard.down()` and `electron.mouse.down()` carry across the app's windows until `up()` releases them, whichever window is active, or every window where they went down closes or crashes, and `mouse.wheel()` sends the buttons held. Launch checks also refuse engine-owned switches spelled with one dash (or `/` on Windows), in any letter case, or with surrounding whitespace, `--inspect-brk-node`, `--inspect-port`, `--debug-port`, `--inspect-publish-uid`, and empty or `=`-containing environment variable names.
