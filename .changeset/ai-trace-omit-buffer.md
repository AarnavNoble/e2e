---
'@e2e-dev/core': patch
---

`--ai-trace` replaces a Node `Buffer` in a model call's output, such as a custom tool's result or provider metadata, with the `[binary N bytes omitted]` note, as it already did for `Uint8Array` and `ArrayBuffer`. A `Buffer` was written as an array of its bytes, which secret redaction does not read.
