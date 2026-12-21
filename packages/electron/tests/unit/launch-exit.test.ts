import { ChildProcess, spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { expect, it, vi } from 'vitest';
import { AppProcess } from '../../src/app-process.ts';
import { withBudget } from '../../src/budget.ts';
import { DialogRouter } from '../../src/dialogs.ts';
import { resolveOptions } from '../../src/options.ts';
import { Windows } from '../../src/windows.ts';

vi.mock('node:child_process', async (original) => ({ ...(await original<typeof import('node:child_process')>()), spawn: vi.fn() }));

it.each([
  { timeoutMs: 3_000, closeAfterMs: 250, message: /exit code 3[\s\S]*license failure/ },
  { timeoutMs: 400, closeAfterMs: 600, message: /exit code 3/ },
])('reports an early exit when stderr closes after $closeAfterMs ms with a $timeoutMs ms launch budget', async ({ timeoutMs, closeAfterMs, message }) => {
  vi.useFakeTimers();
  try {
    const stderr = new PassThrough();
    const child = Object.assign(new ChildProcess(), { stderr, stdio: [null, null, stderr, new PassThrough(), new PassThrough()] });
    vi.mocked(spawn).mockReturnValueOnce(child);
    const app = new AppProcess(resolveOptions({}), new Windows(), new DialogRouter());
    const setup = { executable: 'electron', projectRoot: '.', app: {}, env: {}, userDataDir: '.', events: { log: () => undefined, navigated: () => undefined, versions: () => undefined } };
    const call = { signal: new AbortController().signal, timeoutMs, origin: 'test' } as const;
    const opening = withBudget(call, 'app.open', (budget) => app.launch(setup, call, budget));
    const failure = opening.catch((cause: unknown) => cause);
    stderr.write('license failure');
    child.emit('exit', 3, null);
    // The exit code must survive even when the pipe stays open past the launch deadline.
    await vi.advanceTimersByTimeAsync(closeAfterMs);
    stderr.end();
    expect(await failure).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(message) });
  } finally {
    vi.useRealTimers();
  }
});
