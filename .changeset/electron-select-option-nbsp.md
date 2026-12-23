---
'@e2e-dev/electron': patch
---

Fix `selectOption('Next day')` in Electron apps never matching an option labelled `Next&nbsp;day`, then timing out with an error that lists an identical-looking label. Option labels now match with whitespace normalized on both sides, and an exact match still wins.
