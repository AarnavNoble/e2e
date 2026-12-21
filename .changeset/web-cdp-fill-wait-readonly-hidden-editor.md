---
'@e2e-dev/web': patch
---

Fix `locator.fill()` and `locator.clear()` on Chromium failing at once on an editor that is read-only (`aria-readonly`) or hidden and not yet `contenteditable` while it loads. They now wait for the editor to be visible and editable within the action timeout, as Playwright does.
