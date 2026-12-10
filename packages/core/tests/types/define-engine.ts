/**
 * Compile-time assertions on `defineEngine` inference. Never executed: `tsc`
 * (the package `typecheck` script) is the test, and every `@ts-expect-error`
 * below must stay necessary.
 */

import { launch } from '../../src/core/launch.ts';
import { defineEngine, type EngineCall, type EngineHandle } from '../../src/engine/index.ts';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assertType = <T extends true>(): T | undefined => undefined;

interface Lease {
  readonly endpoint: string;
}

// `prepare` present: `WorkerData` comes from its `workers`, `Extension` from what the opened handle's `extend` returns.
const prepared = defineEngine({
  name: 'typed',
  version: '1.0.0',
  platform: 'web',
  prepare: async (): Promise<{ readonly workers: readonly Lease[] }> => ({ workers: [{ endpoint: 'ws://lease' }] }),
  async start({ worker }) {
    assertType<Equal<typeof worker, Lease | undefined>>();
    return {
      open: async () => ({
        async back(call: EngineCall) {
          assertType<Equal<typeof call, EngineCall>>();
        },
        extend: () => ({ context: { pageName: (): string => 'p' } }),
        dispose: async () => undefined,
      }),
      dispose: async () => undefined,
    };
  },
});
assertType<Equal<typeof prepared, EngineHandle<Lease, 'web', { context: { pageName: () => string } }>>>();

// `prepare` omitted: there is no worker entry to read.
const bare = defineEngine({
  name: 'bare',
  version: '1.0.0',
  platform: 'ios',
  async start({ worker }) {
    assertType<Equal<typeof worker, undefined>>();
    return { open: async () => ({ restart: async () => undefined, dispose: async () => undefined }), dispose: async () => undefined };
  },
});
assertType<Equal<typeof bare, EngineHandle<undefined, 'ios'>>>();

// Any engine is an erased `EngineHandle`, as a target's `engine` holds it.
const erased: readonly EngineHandle[] = [prepared, bare];
void erased;

const browserEngine = defineEngine({
  name: 'aliased',
  version: '1.0.0',
  platform: 'web',
  start: async () => ({
    open: async () => ({
      extend: () => ({ context: { title: (): string => 't', other: 1 }, metadata: { browser: 'toy' }, aliases: { browser: { title: (): string => 't' } } }),
      dispose: async () => undefined,
    }),
    dispose: async () => undefined,
  }),
});

// `launch` types a session's `context` with the members the engine adds, flat, its platform, and its metadata.
export async function launched(): Promise<void> {
  const host = await launch(prepared);
  const session = await host.newSession();
  assertType<Equal<ReturnType<typeof session.context.pageName>, string>>();
  assertType<Equal<typeof session.context.platform, 'web'>>();
  // @ts-expect-error: the engine adds no such member
  session.context.missing();
  // @ts-expect-error: only a deprecated alias name is on the session too
  void session.pageName;
  const aliased = await (await launch(browserEngine)).newSession();
  assertType<Equal<ReturnType<typeof aliased.context.title>, string>>();
  assertType<Equal<typeof aliased.context.metadata.browser, string>>();
  // `browser` is a deprecated alias the engine keeps: on the session, not on `context`.
  assertType<Equal<ReturnType<typeof aliased.browser.title>, string>>();
  // @ts-expect-error: the alias is a top-level fixture only
  void aliased.context.browser;
  // @ts-expect-error: `other` is no alias name, so it is on `context` alone
  void aliased.other;
}

defineEngine({
  name: 'broken',
  version: '1.0.0',
  platform: 'web',
  // @ts-expect-error: a handle's operation takes no handle, so `EngineCall` is its only parameter
  start: async () => ({
    open: async () => ({ back: async (_handle: string, _call: EngineCall) => undefined, dispose: async () => undefined }),
    dispose: async () => undefined,
  }),
});

defineEngine({
  name: 'contract1',
  version: '1.0.0',
  platform: 'web',
  start: async () => ({ open: async () => ({ dispose: async () => undefined }), dispose: async () => undefined }),
  // @ts-expect-error: operations are members of the handle `worker.open()` returns, not of the engine
  back: async () => undefined,
});
