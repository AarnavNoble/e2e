---
'e2e': minor
---

**Breaking:** Change `services` to start independent services in parallel instead of one at a time in key order.

Each service's `startupTimeout` counts from when its `needs` are ready.

#### Migration

If a service requires another service to be ready first, list it in `needs` instead of relying on key order in `services`:

```diff
  export default defineConfig({
    services: {
      db,
      api: server({
        executable: 'node',
        args: ['server.mjs'],
        port: 3000,
+       needs: { db },
      }),
    },
  });
```

See [Services](https://e2e.com/docs/services#use-a-service-in-another-service).
