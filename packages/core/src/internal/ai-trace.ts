/** Async-local test and step attribution, shared by the runner and the AI trace recorder. */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { StepRecord } from '../run/steps.ts';

interface Attribution {
  readonly test: string;
  readonly testId: string;
  readonly target: string;
  readonly agent: string;
  readonly attempt: number;
  readonly api?: string;
  readonly label?: string;
}

interface Verdict {
  readonly status: string;
  readonly error?: { readonly code: string; readonly message: string };
}

/** Shared timing and verdict for an attempt or step. Each recorder owns its spans. */
interface ActiveScope {
  readonly scope: Attribution;
  readonly parent?: ActiveScope;
  readonly startMs: number;
  endMs?: number;
  verdict?: Verdict;
}

export const scopeStorage = new AsyncLocalStorage<ActiveScope>();

/** Keep the runner's settled verdict, including setup contract and expected failures. */
export async function withAiTraceScope<T extends Verdict>(
  scope: Attribution,
  work: () => Promise<T>,
): Promise<T> {
  const active: ActiveScope = { scope, startMs: Date.now() };
  try {
    const result = await scopeStorage.run(active, work);
    active.verdict = result;
    return result;
  } catch (error) {
    active.verdict = { status: 'failed' };
    throw error;
  } finally {
    active.endMs = Date.now();
  }
}

/** The step recorder fills in status and error after the body settles, including cancellation. */
export function withAiTraceStep<T>(
  record: Pick<StepRecord, 'api' | 'label' | 'status' | 'error'>,
  work: () => Promise<T>,
): Promise<T> {
  const parent = scopeStorage.getStore();
  if (!parent) return work();
  const active: ActiveScope = {
    parent: parent.parent ?? parent,
    scope: { ...parent.scope, api: record.api, label: record.label },
    startMs: Date.now(),
    verdict: record,
  };
  const end = (): void => {
    active.endMs = Date.now();
  };
  // Not `await` in an async function: its frame, on every step, pushes the test's line past the ten frames Node keeps in a
  // failure's stack, so the report names the step's call instead of the line the failure unwound through. Not `finally`
  // either: its extra turns let a poll that cut the step return first and report the step as not awaited.
  let pending: Promise<T>;
  try {
    pending = scopeStorage.run(active, work);
  } catch (cause) {
    end();
    return Promise.reject(cause);
  }
  return pending.then(
    (value) => {
      end();
      return value;
    },
    (cause: unknown) => {
      end();
      throw cause;
    },
  );
}
