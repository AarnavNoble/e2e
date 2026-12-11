---
"e2e": patch
"@e2e-dev/core": patch
"@e2e-dev/acp": patch
---

Cached `agent.act` steps now run read-only project tools again during replay instead of skipping them, including tools passed to one `agent.act` call. Replay continues only when each tool returns the same result as before. When a tool returns different data, throws, or returns output that can't be cached, replay hands the rest of the step to the agent, or fails with `REPLAY_MISSING` under `--strict-cache`. Recordings made before this release keep skipping read-only tools until you delete them (`npx e2e cache clear`, or the entry's file) and record the step again. [Cached runs](https://e2e.com/docs/tools#cached-runs)

Also in this change:

- When replay hands off, the agent receives each replayed read-only tool's trimmed non-secret JSON output, and custom executors receive it in `ctx.replayedPrefix.replayedActions`. A tool call whose input or output holds a secret stops replay there.
- In `read-write` mode, e2e updates the cache entry after a changed tool output once the run passes and confirms the step.
- Recording now stops at the first gap and stores nothing after it. Older entries with actions after a gap update on their next confirmed `read-write` run.
- When replay can't confirm whether the first recorded action took effect, it now hands off to the agent with a warning instead of counting as a cache miss. The ACP executor now tells its coding agent when replay stopped before any recorded action completed.
- Custom executors, including ACP's `claudeCode()` and `codex()`, now replay read-only tools passed to `agent.act(..., { tools })` when offered through `createProjectTools(ctx, ctx.step.tools ?? {})`. Tools an executor brings itself end the recording as a gap at their first call.
- e2e now redacts numbers in tool results that match a configured secret, such as `{ code: 482910 }` when `"482910"` is a secret, before sending them to the model or to an ACP coding agent. Tools with `toModelOutput` still receive the original numbers, and e2e redacts their output afterward.
