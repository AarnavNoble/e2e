import { errorMessage, InfrastructureError } from '@e2e-dev/core/lib/internal/errors';
import { NEVER_ABORTS } from '@e2e-dev/core/lib/internal/time';
import { processSecrets } from '@e2e-dev/core/lib/run/secrecy';
import type { StandaloneHostOptions } from '@e2e-dev/core/lib/run/standalone';
import type { ResolvedRunConfig, ResolvedService } from '../config/resolve-run.ts';
import { SharedProcesses, type Acquired, type AcquireHandlers } from '../run/process-pool.ts';
import { mergeServices, startByNeeds, startServices, type RunServices } from '../run/services.ts';

interface SessionStart {
  readonly config: ResolvedRunConfig;
  readonly signal: AbortSignal;
  readonly env: NodeJS.ProcessEnv;
  readonly notice?: StandaloneHostOptions['notice'];
}

type HeldService = RunServices & { readonly name: string; readonly order: number; readonly ready: boolean };
type Failure = (cause: unknown) => void;

async function release(held: HeldService[], onFailure: Failure): Promise<void> {
  for (const part of held.splice(0).toSorted((a, b) => b.order - a.order)) {
    try {
      await part.stop(onFailure);
    } catch (cause) {
      onFailure(cause);
    }
  }
}

export class ServicePool {
  private readonly shared = new SharedProcesses<HeldService>();
  private started = 0;

  async start(file: string, services: readonly ResolvedService[], options: SessionStart, onFailure: Failure): Promise<RunServices> {
    const held: Acquired<HeldService>[] = [];
    try {
      await startByNeeds(services, options.signal, async (service, signal, startFailed) => {
        held.push(await this.hold(file, service, options, signal, { startFailed, stopFailed: onFailure, stopLater: (cancelled) => held.push(cancelled) }));
      });

      const ready = services.flatMap(({ name }) => held.filter((part) => part.name === name));

      for (const { name, exited } of ready) {
        if (exited.aborted) {
          throw new InfrastructureError('APP_UNREACHABLE', `service "${name}" stopped while the session started its services: ${errorMessage(exited.reason)}`, { cause: exited.reason });
        }
      }

      const values = mergeServices(ready);
      return { ...values, stop: (failure) => release(held, failure) };
    } catch (cause) {
      await release(held, onFailure);
      throw cause;
    }
  }

  private hold(file: string, service: ResolvedService, options: SessionStart, signal: AbortSignal, handlers: AcquireHandlers<HeldService>): Promise<Acquired<HeldService>> {
    const { config, env, notice } = options;
    const cleanupFailed = (cause: unknown) => notice?.('service', `cleanup after a failed start: ${errorMessage(cause)}`, 'warning');
    const key = JSON.stringify([file, service.name]);
    return this.shared.acquire(key, async (scope, exited, startFailed): Promise<HeldService> => {
      const needed: HeldService[] = [];
      const watching = new AbortController();
      try {
        const needs = config.services.filter(({ name }) => service.needs.includes(name));
        const holds = await Promise.allSettled(needs.map((need) => this.hold(file, need, options, scope, { startFailed, stopFailed: cleanupFailed, stopLater: (cancelled) => needed.push(cancelled) })));
        const dependencies = holds.flatMap((hold) => (hold.status === 'fulfilled' ? [hold.value] : []));
        const rejected = holds.find((hold) => hold.status === 'rejected');
        needed.push(...dependencies);
        if (rejected !== undefined) throw rejected.reason;

        for (const dependency of dependencies) {
          if (dependency.exited.aborted) exited(dependency.exited.reason);
          else dependency.exited.addEventListener('abort', () => exited(dependency.exited.reason), { once: true, signal: watching.signal });
        }

        const order = ++this.started;
        let ready = false;
        const started = await startServices([service], {
          signal: scope,
          force: NEVER_ABORTS,
          ready: (name, ms) => {
            ready = true;
            notice?.('service', `"${name}" started in ${ms} ms`);
          },
          startFailed,
          stopFailed: cleanupFailed,
          registry: config,
          needed: mergeServices(needed),
          projectRoot: config.projectRoot,
          env,
          notice: (name, message, level) => notice?.('service', processSecrets.redact(`service "${name}": ${message}`), level),
          failed: (_name, cause) => {
            exited(cause);
            notice?.('service', processSecrets.redact(cause.message), 'warning');
          },
        });

        let stopping: Promise<void> | undefined;
        const stopFailures: unknown[] = [];
        const record = (cause: unknown) => stopFailures.push(cause);
        const stop = async () => {
          watching.abort();
          try {
            await started.stop(record);
          } finally {
            await release(needed, record);
          }
        };
        return {
          ...started,
          name: service.name,
          order,
          ready,
          async stop(stopFailed) {
            await (stopping ??= stop());
            for (const cause of stopFailures) stopFailed(cause);
          },
        };
      } catch (cause) {
        watching.abort();
        await release(needed, cleanupFailed);
        throw cause;
      }
    }, signal, handlers);
  }

  drained(): Promise<void> {
    return this.shared.drained();
  }
}
