---
'@e2e-dev/core': patch
---

Cached taps, hovers, and drags wait until the pixel they will send falls inside the recorded control. During a drag, replay can wait for either endpoint to appear. If a recorded point distinguishes same-named controls, replay stops when one of them leaves the visible area during the wait. Points recorded outside controls replay as before.
