---
'@e2e-dev/dom': patch
'@e2e-dev/web': patch
---

Fix `getByRole()` with `name` and `toHaveAccessibleName()` leaving out the `<desc>` text of a hidden SVG that names an element through `aria-labelledby`. `<button aria-labelledby="chart">` with `<svg id="chart" style="display:none"><desc>Sales</desc><text>Up 20%</text></svg>` is now named "Sales Up 20%", as in Playwright and Chrome.
