---
'@e2e-dev/web': patch
---

Fix `keyboard.press('Shift+ArrowDown')` on Chromium leaving Shift down when `keyboard.down('Shift')` already held it. The press now releases every modifier it names, as Playwright does, so a later `click()` is no longer a Shift-click.
