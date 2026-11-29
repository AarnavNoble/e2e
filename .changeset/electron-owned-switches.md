---
'@e2e-dev/electron': patch
---

`app.launchArguments` and `electron.launch({ launchArguments })` refuse the switches the engine owns however Chromium would read them: after one dash as well as two (`-remote-debugging-port=9222`), with whitespace around them, after a slash and in any letter case on Windows, and Node's other inspector switches (`--inspect-port`, `--inspect-wait`, `--inspect-brk-node`, `--debug-port`). Each one used to reach the app and could open a second debugging port or break the launch. A packaged app named by its `.asar` archive is bound to that archive when Electron does not report the app's path, so a window that shows a file next to the archive is not observed.
