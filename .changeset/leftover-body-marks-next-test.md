---
'e2e': patch
---

Fix code a timed-out test left running acting on the next test in the worker. An `expect.soft` failure from it is now dropped instead of failing that test, and `test.setTimeout()`, `test.slow()`, and `test.fail()` from it throw `INVALID_ARGUMENT` instead of changing the next test's timeout or marking it expected to fail, without that refusal being charged to the next test.
