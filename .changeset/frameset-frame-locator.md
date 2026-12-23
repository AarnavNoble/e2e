---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `frameLocator()` on Chromium failing with `INVALID_LOCATOR` for a `<frame>` in a `<frameset>` page. It now enters the frame, as Playwright does, so locators and actions inside a legacy frameset page work.
