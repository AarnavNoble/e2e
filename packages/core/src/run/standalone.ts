/**
 * The worker an `@e2e-dev/core` host, a made context, or an `e2e mcp` session
 * keeps alive between attempts. What differs by kind is a `WorkerPolicy`:
 * `openCoreHost` here, `made-contexts.ts` for `context.create()`, and
 * `mcp/attempt.ts` for `e2e mcp`.
 */

import type { ResolvedConfig, ResolvedTarget } from '../config/resolve.ts';
import type { EngineHandle } from '../engine/index.ts';
import { DebugTrace } from '../internal/debug.ts';
import { classifyError, InfrastructureError, serializeError, type SerializedError } from '../internal/errors.ts';
import { realmSlot } from '../internal/realm-slot.ts';
import { uuidv7 } from '../internal/ids.ts';
import { EngineSessions, type EngineSessionsOptions } from './engine-sessions.ts';
import type { AppProcesses } from './managed-process.ts';
import { outputLayout } from './output.ts';
import type { ProcessPool } from './process-pool.ts';
import { PreparedEngines, recordingNotices, startDeclaredProcesses, validateEngine, type ProcessHooks } from './provision.ts';
import { processSecrets } from './secrecy.ts';
import { SessionStore } from './sessions.ts';
import {
  checkStandaloneOptions, launchAttempt, type AttemptPolicy, type StandaloneAttempt, type StandaloneSessionOptions,
} from './standalone-attempt.ts';

export interface StandaloneHostOptions {
  readonly config: ResolvedConfig;
  readonly target: ResolvedTarget;
  /** Set by a `launch()` host, for its engine; see `EnginePrepareInfo.hostId`. */
  readonly hostId?: string | undefined;
  readonly headed: boolean;
  readonly env: NodeJS.ProcessEnv;
  readonly signal: AbortSignal;
  readonly processes?: ProcessPool | undefined;
  /**
   * Service values passed to `app.command.env` as `services` and exposed by
   * the `services` fixture. Empty unless set.
   */
  readonly services?: Readonly<Record<string, unknown>> | undefined;
  readonly notice?: (target: string, message: string, level?: 'info' | 'warning') => void;
  readonly debug?: DebugTrace;
  /** See `EngineSessionsOptions.holdSecrets`. */
  readonly holdSecrets?: ((release: () => void) => void) | undefined;
}

export interface StandaloneHost<Sessions extends EngineSessions = EngineSessions> {
  /** The worker's engine sessions, as its policy made them. */
  readonly sessions: Sessions;
  /** One attempt at a time: the next may open once the previous close settled. */
  openAttempt(options: StandaloneSessionOptions): Promise<StandaloneAttempt>;
  close(): Promise<readonly SerializedError[]>;
}

/** What a kind of worker adds: its environment inheritance, live-session flag, and session runner. */
export interface WorkerPolicy<Sessions extends EngineSessions = EngineSessions> extends AttemptPolicy {
  /**
   * Whether `env` comes from another host's worker, so it already holds what
   * that host's engine prepared, such as a provider's leased browsers. This
   * worker's own preparation then wins on a clash; otherwise `env` does.
   */
  readonly inheritsEnv?: boolean;
  /** Whether the worker serves a live `e2e mcp` session, which its engine is told; see `EngineInitInfo.liveSession`. */
  readonly liveSession?: boolean;
  /** The worker's engine sessions, given where its results go. */
  sessions(options: EngineSessionsOptions & { readonly artifactsRoot: string }): Sessions;
  /**
   * Whether a failed teardown still gives the engine instance back. A core
   * host keeps it: its isolation is uncertain, so no later host may reuse
   * it. `e2e mcp` gives it back, since its next `open_session` is the retry.
   */
  readonly releasesEngineAfterFailedTeardown?: boolean;
  /** The error when another worker owns the engine instance; `WORKER_PROTOCOL` by default. */
  engineInUse?(): Error;
}

/**
 * Where the worker is between attempts. `retired` follows an attempt whose
 * engine cleanup failed: its isolation is uncertain, so no later attempt may
 * reuse the worker.
 */
type WorkerState =
  | { readonly phase: 'idle' }
  | { readonly phase: 'opening'; readonly pending: Promise<StandaloneAttempt> }
  | { readonly phase: 'live'; readonly attempt: StandaloneAttempt }
  | { readonly phase: 'retired' };

const engineOwners = realmSlot<WeakSet<object>>('e2e.standalone.engines.v1');

function owners(): WeakSet<object> {
  let set = engineOwners.get(globalThis);
  if (set === undefined) {
    set = new WeakSet<object>();
    engineOwners.set(globalThis, set);
  }
  return set;
}

/** Whether a standalone worker in this process owns `engine`. */
export function isEngineOwned(engine: EngineHandle): boolean {
  return owners().has(engine);
}

/** No host may drive an engine instance another host owns. */
function refuseOwnedEngine(engine: object, inUse: (() => Error) | undefined): void {
  if (!owners().has(engine)) return;
  throw inUse?.() ?? new InfrastructureError('WORKER_PROTOCOL', 'the engine instance already belongs to an e2e host');
}

/** A standalone worker owns its engine from before prepare until its teardown settles cleanly. */
function claimEngine(engine: object): () => void {
  owners().add(engine);
  return () => owners().delete(engine);
}

/**
 * An `@e2e-dev/core` host: a worker whose sessions publish no attempt to
 * `globalThis` and hold no process-wide secret registry, so any number of
 * hosts coexist in one process. It owns its engine instance. Its artifact
 * folders are named after `hostId`, never the target, whose name is the
 * platform an engine reports, and a platform can be a secret's value.
 */
export function openCoreHost(options: StandaloneHostOptions & { readonly hostId: string }): Promise<StandaloneHost> {
  return openWorker(options, {
    sessions: (sessionOptions) => new EngineSessions(sessionOptions),
    identity: (attemptId) => ({ testId: `core:${attemptId}`, segments: ['core', `host-${options.hostId}-${attemptId}`] }),
  });
}

/** Prepares, starts app processes, and initializes one worker of the policy's kind. */
export async function openWorker<Sessions extends EngineSessions>(
  options: StandaloneHostOptions,
  policy: WorkerPolicy<Sessions>,
): Promise<StandaloneHost<Sessions>> {
  const { config, target } = options;
  const hostEnd = new AbortController();
  const signal = AbortSignal.any([options.signal, hostEnd.signal]);
  const debug = options.debug ?? new DebugTrace(false);
  const notice = (targetName: string, message: string, level?: 'info' | 'warning'): void => {
    options.notice?.(processSecrets.redact(targetName), processSecrets.redact(message), level);
  };
  const runId = uuidv7();
  const grade = validateEngine(target);
  for (const message of recordingNotices([{ target, pairs: [] }], new Map([[target.name, grade]]))) notice(target.name, message);
  refuseOwnedEngine(target.engine, policy.engineInUse);
  const releaseEngine = claimEngine(target.engine);
  const engines = new PreparedEngines();
  const layout = outputLayout(config.output);
  const sessionStore = SessionStore.create(runId, layout.sessions);
  const errors: SerializedError[] = [];
  const failure = (cause: unknown): void => {
    errors.push(serializeError(classifyError(cause), { phase: 'cleanup', projectRoot: config.projectRoot, redact: processSecrets.redact }));
  };
  let processes: AppProcesses | undefined;
  let executor: Sessions | undefined;
  let tearingDown: Promise<void> | undefined;
  /** Releases every owner once, whichever of host close or a retiring attempt gets there first. */
  const teardown = (): Promise<void> => {
    tearingDown ??= (async () => {
      // Only teardown's own failures decide engine reuse; run errors collected
      // before dispose (such as a failed beforeAll hook) still surface from
      // close(), but do not mean teardown left the engine dirty.
      let teardownFailed = false;
      const teardownFailure = (cause: unknown): void => {
        teardownFailed = true;
        failure(cause);
      };
      const priorRunErrors = executor?.collectedRunErrors().length ?? 0;
      try {
        await executor?.dispose();
      } catch (cause) { teardownFailure(cause); }
      const runErrors = executor?.collectedRunErrors() ?? [];
      if (runErrors.length > priorRunErrors) teardownFailed = true;
      errors.push(...runErrors.map((error) => error.error));
      try {
        await engines.finish({ runId, hostId: options.hostId, env: options.env, timeoutMs: config.cleanupTimeout, notice, onFailure: teardownFailure });
      } catch (cause) { teardownFailure(cause); }
      try { await processes?.stop(teardownFailure); } catch (cause) { teardownFailure(cause); }
      try { sessionStore.cleanup(); } catch (cause) { teardownFailure(cause); }
      if (!teardownFailed || policy.releasesEngineAfterFailedTeardown === true) releaseEngine();
    })();
    return tearingDown;
  };
  try {
    const prepared = await engines.prepare(target, 1, {
      runId, hostId: options.hostId, projectRoot: config.projectRoot, env: options.env, signal, headed: options.headed, notice,
    });
    const hooks: ProcessHooks = {
      ci: config.ci,
      env: options.env,
      notice: (message: string) => notice('app', message),
      // A session on the dead process fails its next step; the notice says why, with recent output when the command sets `log`.
      commandExited: (_targets, cause) => notice('app', cause.message, 'warning'),
    };

    processes = await startDeclaredProcesses([target], config.projectRoot, hooks, signal, debug, { services: options.services, pool: options.processes });

    if (signal.aborted) {
      throw new InfrastructureError('CANCELLED', `opening a host on target "${target.name}" was cancelled`);
    }

    executor = policy.sessions({
      config, target, runId, hostId: options.hostId, artifactsRoot: layout.results, sessionStore,
      headed: options.headed, ...(policy.liveSession === true ? { liveSession: true } : {}), workerSlot: 0, env: policy.inheritsEnv === true ? { ...options.env, ...prepared?.env } : { ...prepared?.env, ...options.env },
      interruptSignal: signal, debug, services: options.services, holdSecrets: options.holdSecrets,
      events: { onNotice: (message) => notice(target.name, message) },
    });

    await executor.initEngineOnce();

    if (signal.aborted) {
      throw new InfrastructureError('CANCELLED', `opening a host on target "${target.name}" was cancelled`);
    }
  } catch (cause) {
    hostEnd.abort();
    await teardown();
    for (const error of errors) notice(target.name, error.message);
    throw cause;
  }
  const worker = { config, target, runId, executor, resultsDir: layout.results, debug, signal };
  let state: WorkerState = { phase: 'idle' };
  let closing: Promise<readonly SerializedError[]> | undefined;

  /** Cancels a launch before awaiting it, then ends the attempt before disposing its worker. */
  const close = (): Promise<readonly SerializedError[]> => {
    closing ??= (async () => {
      hostEnd.abort();
      if (state.phase === 'opening') await state.pending.catch(() => undefined);
      if (state.phase === 'live') {
        try {
          errors.push(...await state.attempt.close());
        } catch (cause) { failure(cause); }
      }
      await teardown();
      return errors;
    })();
    return closing;
  };

  /** Opens one attempt on the idle worker, claiming its slot synchronously so overlapping opens are rejected. */
  const openAttempt = (sessionOptions: StandaloneSessionOptions): Promise<StandaloneAttempt> => {
    if (closing !== undefined || state.phase === 'retired') return Promise.reject(new InfrastructureError('WORKER_PROTOCOL', 'the e2e host is closed'));
    if (state.phase !== 'idle') return Promise.reject(new InfrastructureError('WORKER_PROTOCOL', 'the e2e host already has an opening, live, or closing session'));
    try {
      checkStandaloneOptions(worker, sessionOptions);
    } catch (cause) { return Promise.reject(cause); }
    let launchRetires = false;
    const pending = launchAttempt(worker, policy, sessionOptions, async ({ cleanup, launchErrors }) => {
      if (cleanup === 'complete') {
        state = { phase: 'idle' };
        return;
      }
      // Recorded before teardown counts its own failures, which alone decide engine reuse.
      errors.push(...launchErrors ?? []);
      // A failed launch stays opening until teardown settles, so close() waits for it.
      if (state.phase === 'opening') launchRetires = true;
      else state = { phase: 'retired' };
      hostEnd.abort();
      await teardown();
    }).then(
      (attempt) => {
        state = { phase: 'live', attempt };
        return attempt;
      },
      (cause: unknown) => {
        state = launchRetires ? { phase: 'retired' } : { phase: 'idle' };
        throw cause;
      },
    );
    state = { phase: 'opening', pending };
    return pending;
  };
  return { sessions: executor, openAttempt, close };
}
