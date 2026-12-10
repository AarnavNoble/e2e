---
'@e2e-dev/core': patch
'e2e': patch
'@e2e-dev/web': patch
'@e2e-dev/electron': patch
---

`app.screenshot(label, { fullPage, clip })` captures the whole scrollable page or one rectangle of it, and `expect(screen).toHaveScreenshot({ fullPage, clip })` compares them, as Playwright's `page.screenshot` and `toHaveScreenshot` do. A `clip` of the viewport needs no new capability: e2e cuts it from the engine's screenshot on any engine that observes and writes PNG screenshots. `fullPage` needs an engine that captures the whole page: it receives `{ fullPage, clip }` in `artifacts.screenshot` and `fullPage` beside `pixels` in `observe`, reports where the viewport sits in full-page pixels as `ObservationPixels.scroll`, and fails with `UNSUPPORTED_CAPABILITY` when it cannot capture the whole page. The web and Electron engines capture it and mask secure fields across the whole page. A locator's `toHaveScreenshot` takes neither option.
