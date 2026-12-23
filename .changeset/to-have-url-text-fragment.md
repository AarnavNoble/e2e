---
'e2e': patch
---

Fix `expect(screen).toHaveURL()` failing after a text-highlight link such as `/page#returns:~:text=Return`. It now compares the URL without the `:~:text=` directive, as the page's `location.href` and Playwright do, so `toHaveURL('/page#returns')` passes.
