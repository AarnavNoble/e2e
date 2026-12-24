import { InfrastructureError } from '@e2e-dev/core/lib/internal/errors';
import { abortError, withAbort } from '@e2e-dev/core/lib/internal/time';

interface SharedProcess {
  readonly ready?: boolean;
  stop(onFailure: (cause: unknown) => void): Promise<void>;
}

interface SharedEntry<Held extends SharedProcess> {
  users: number;
  readonly abandon: AbortController;
  readonly exit: AbortController;
  readonly failure: AbortController;
  readonly started: Promise<Held>;
}

export type Acquired<Held> = Held & { readonly exited: AbortSignal };

export interface AcquireHandlers<Held> {
  readonly startFailed?: (cause: unknown) => void;
  readonly stopFailed: (cause: unknown) => void;
  readonly stopLater?: (held: Acquired<Held>) => void;
}

const gaveUp = (): Error => new InfrastructureError('CANCELLED', 'gave up waiting on a shared process start');

export class SharedProcesses<Held extends SharedProcess = SharedProcess> {
  private readonly entries = new Map<string, SharedEntry<Held>>();
  private readonly draining = new Map<string, Promise<unknown>>();

  async acquire(
    key: string,
    start: (signal: AbortSignal, exited: (cause: unknown) => void, failed: (cause: unknown) => void) => Promise<Held>,
    signal: AbortSignal,
    handlers: AcquireHandlers<Held>,
  ): Promise<Acquired<Held>> {
    if (signal.aborted) throw abortError(signal, gaveUp);
    let entry = this.entries.get(key);
    if (entry === undefined) {
      const drained = (this.draining.get(key) ?? Promise.resolve()).catch(() => undefined);
      const abandon = new AbortController();
      const failure = new AbortController();
      const created: SharedEntry<Held> = {
        users: 0,
        abandon,
        exit: new AbortController(),
        failure,
        started: withAbort(drained, abandon.signal, gaveUp).then(async () => {
          try {
            return await start(abandon.signal, (cause) => this.exited(key, created, cause), (cause) => failure.abort(cause));
          } catch (cause) {
            this.forget(key, created);
            throw cause;
          }
        }),
      };
      created.started.catch(() => undefined);
      this.entries.set(key, created);
      entry = created;
    }
    const shared = entry;
    const failure = shared.failure.signal;
    const startFailed = (): void => handlers.startFailed?.(failure.reason);
    shared.users += 1;

    if (failure.aborted) startFailed();
    else failure.addEventListener('abort', startFailed, { once: true });

    try {
      const processes = await withAbort(shared.started, signal, gaveUp);
      return { ...processes, exited: shared.exit.signal, stop: (stopFailed) => this.release(key, shared, stopFailed) };
    } catch (cause) {
      await this.release(key, shared, handlers.stopFailed, handlers.stopLater).catch(() => undefined);
      if (failure.aborted) await shared.started.catch(() => undefined);
      throw cause;
    } finally {
      failure.removeEventListener('abort', startFailed);
    }
  }

  private async release(
    key: string,
    entry: SharedEntry<Held>,
    stopFailed: AcquireHandlers<Held>['stopFailed'],
    stopLater?: AcquireHandlers<Held>['stopLater'],
  ): Promise<void> {
    entry.users -= 1;

    if (entry.users > 0) {
      return;
    }

    let stopped = (): void => undefined;
    const stopping = new Promise<void>((resolve) => {
      stopped = resolve;
    });

    this.drain(key, stopping);
    this.forget(key, entry);
    entry.abandon.abort();

    const held = await entry.started.catch(() => undefined);

    const stop: SharedProcess['stop'] = async (onFailure) => {
      try {
        await held?.stop(onFailure);
      } finally {
        stopped();
      }
    };

    if (held?.ready === true && stopLater !== undefined) {
      stopLater({ ...held, exited: entry.exit.signal, stop });
      return;
    }

    await stop(stopFailed);
  }

  private exited(key: string, entry: SharedEntry<Held>, cause: unknown): void {
    if (this.entries.get(key) !== entry) return;
    this.forget(key, entry);
    this.drain(key, entry.started.then((held) => held.stop(() => undefined), () => undefined));
    entry.exit.abort(cause);
  }

  private drain(key: string, work: Promise<unknown>): void {
    const prior = this.draining.get(key);
    const tracked = prior === undefined ? work : Promise.allSettled([prior, work]);
    this.draining.set(key, tracked);
    const clear = (): void => {
      if (this.draining.get(key) === tracked) this.draining.delete(key);
    };
    tracked.then(clear, clear);
  }

  async drained(): Promise<void> {
    while (this.draining.size > 0) await Promise.allSettled(this.draining.values());
  }

  private forget(key: string, entry: SharedEntry<Held>): void {
    if (this.entries.get(key) === entry) this.entries.delete(key);
  }
}
