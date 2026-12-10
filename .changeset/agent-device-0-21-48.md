---
'@e2e-dev/mobile': patch
'@e2e-dev/e2b': patch
'@e2e-dev/limrun': patch
'@e2e-dev/revyl': patch
'@e2e-dev/testmu': patch
---

Bump agent-device, `@agent-device/revyl`, and `@agent-device/testmu` to 0.21.48. `@e2e-dev/e2b`, `@e2e-dev/limrun`, `@e2e-dev/revyl`, and `@e2e-dev/testmu` match their agent-device to the engine's, so they now need `@e2e-dev/mobile` 0.14.0 or newer, the first release that runs 0.21.48.

On an iOS simulator, agent-device now sends taps and field clears as touchscreen and keyboard events inside the simulator, with no XCTest fallback. A simulator that has lost those input services fails the step with `UNSUPPORTED_CAPABILITY` and a hint to restart the simulator.
