---
'@e2e-dev/web': patch
---

Fix a Chromium screenshot taken while the page navigates timing out. The wait for web fonts before a screenshot now stops as soon as the page starts to navigate, as in Playwright, and a screenshot whose page loaded another document during that wait is taken again once the new document has painted.
