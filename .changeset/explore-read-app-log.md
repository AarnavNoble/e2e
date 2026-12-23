---
'e2e': patch
'@e2e-dev/core': patch
---

Add `read_app_log` to `e2e explore` so the explorer catches console errors and warnings, uncaught exceptions, failed requests, and HTTP error responses hidden behind the UI, and reserve `read_app_log` as a built-in tool name.

```bash
npx e2e explore 'Check the profile settings and report any broken saves'
```

See [Errors the screen hides](https://e2e.com/docs/explore#errors-the-screen-hides).
