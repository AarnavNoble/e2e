---
'@e2e-dev/web': patch
---

Fix `locator.setInputFiles()` on Chromium giving `application/octet-stream`, or another type than Playwright, to a file from memory with an empty `mimeType` and an extension such as `.geojson`, `.gltf`, `.glb`, or `.mdx`. The type now comes from the same extension lookup that Playwright uses.
