---
'e2e': minor
---

**Breaking:** Add `level` and `source` to the `notice` event reporters and `onEvent` receive, and remove the service name, filter name, and `warning:` label from the start of its `message`.

#### Migration

Read the origin and severity from the event instead of parsing `message`:

```diff
  onEvent(event) {
    if (event.type !== 'notice') return;
-   if (event.message.startsWith('warning: ')) warnings.push(event.message);
-   if (event.message.startsWith('service "app": ')) appLines.push(event.message);
+   if (event.level === 'warning') warnings.push(event.message);
+   if (event.source.kind === 'service' && event.source.name === 'app') appLines.push(event.message);
  },
```

In the terminal, a filter's summary line now has a colon after its name, as in `areas: kept 1 of 3 tests, left out 2`.

`NoticeLevel` and `NoticeSource` are exported from `e2e`. See [Notices](https://e2e.com/docs/reference/reporters#notices).
