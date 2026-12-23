import type { SurvivedFailure } from '@e2e-dev/core/lib/cache/context';
import { classifyError, E2EError, TestError } from '@e2e-dev/core/lib/internal/errors';
import { leftRunning } from '@e2e-dev/core/lib/run/operation-scope';
import type { StepRecorder } from '@e2e-dev/core/lib/run/steps';
import { currentAttempt } from './attempt.ts';

const KEPT_CODES: ReadonlySet<string> = new Set(['ASSERTION_FAILED', 'LOCATOR_AMBIGUOUS']);

export class SoftFailures {
  readonly survived: SurvivedFailure[] = [];
  private readonly failures: E2EError[] = [];
  private readonly steps: StepRecorder | undefined;
  private open = true;

  constructor(steps?: StepRecorder) {
    this.steps = steps;
  }

  keep(error: E2EError): boolean {
    if (!this.open || !KEPT_CODES.has(error.code)) return false;
    this.failures.push(error);
    if (this.steps !== undefined) {
      this.survived.push({
        lastVerifiedStepIndex: this.steps.lastVerifiedStepIndex,
        completedAgents: this.steps.completedAgentSteps,
        failedStepIndex: -1,
        implicates: true,
      });
    }
    return true;
  }

  close(redact: (text: string) => string): TestError | undefined {
    this.open = false;
    const failures = this.failures.splice(0);
    const [first] = failures;
    if (first === undefined) return undefined;
    const count = failures.length;
    const lines = [
      `${count} soft assertion${count === 1 ? '' : 's'} failed`,
      ...failures.map((failure, i) => `${i + 1}. ${redact(failure.message).split('\n').join('\n   ')}`),
    ];
    const error = new TestError('ASSERTION_FAILED', lines.join('\n'));
    const origin = first.cause instanceof Error && first.cause.stack !== undefined ? first.cause : first;
    if (origin.stack !== undefined) error.stack = [`${error.name}: ${error.message}`, ...framesOf(origin, redact)].join('\n');
    return error;
  }
}

function keepOrThrow(error: unknown, soft: Pick<SoftFailures, 'keep'> | undefined): void {
  if (soft?.keep(classifyError(error)) !== true) throw error;
}

const LEFT_BEHIND: Pick<SoftFailures, 'keep'> = { keep: (error) => KEPT_CODES.has(error.code) };

const CHAINS: ReadonlySet<string | symbol> = new Set(['not', 'resolves', 'rejects']);

export function soften<E extends object>(expectation: E): E {
  return new Proxy(expectation, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key, target);
      if (CHAINS.has(key) && typeof value === 'object' && value !== null) return soften(value);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]): unknown => {
        const soft = leftRunning() ? LEFT_BEHIND : currentAttempt()?.soft;
        let result: unknown;
        try {
          result = (value as (...args: unknown[]) => unknown).apply(target, args);
        } catch (error) {
          keepOrThrow(error, soft);
          return undefined;
        }
        if (result instanceof Promise) return result.catch((error: unknown) => keepOrThrow(error, soft));
        return result;
      };
    },
  });
}

function framesOf(error: Error, redact: (text: string) => string): string[] {
  const stack = error.stack ?? '';
  const header = error.message === '' ? error.name : `${error.name}: ${error.message}`;
  if (stack === header) return [];
  if (stack.startsWith(`${header}\n`)) return stack.slice(header.length + 1).split('\n');
  return redact(stack).split('\n').filter((line) => /^\s+at\s/.test(line));
}
