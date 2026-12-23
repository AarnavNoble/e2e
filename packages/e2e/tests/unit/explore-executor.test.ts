import { describe, expect, it } from 'vitest';
import type { ToolExecutionOptions } from 'ai';
import { appLogReaders, type AgentAppLogReader } from '@e2e-dev/core/lib/agent/app-log';
import { AgentError } from '@e2e-dev/core/lib/agent/error';
import { withToolContext } from '@e2e-dev/core/lib/agent/tool';
import type { AppLogRecord } from '@e2e-dev/core/lib/run/steps';
import { createAppLogTool, createFindingTool } from '../../src/explore/executor.ts';
import { ExploreState } from '../../src/explore/state.ts';

describe('the finding tool', () => {
  const report = { title: 'Total shows $0.00', kind: 'issue', severity: 4, expected: 'a total', actual: '$0.00', reproduction: ['open the cart'] };

  function reporting(state: ExploreState, pending: 'observe' | 'attachScreenshot') {
    const { tool } = createFindingTool(state);
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    const attached: string[] = [];
    const options = withToolContext({ toolCallId: 'call-1', messages: [] } as unknown as ToolExecutionOptions<unknown>, {
      observe: async () => {
        if (pending === 'observe') await released;
        return { revision: 3, pixels: {} } as never;
      },
      attachScreenshot: async (_pixels, label) => {
        attached.push(label);
        if (pending === 'attachScreenshot') await released;
        return 'attempt-1:artifact:0';
      },
    });
    const done = Promise.resolve(tool.execute!(report, options));
    return { done, release, attached };
  }

  for (const pending of ['observe', 'attachScreenshot'] as const) {
    it(`records a finding against the step it was reported in, when that step ended at its deadline during ${pending}`, async () => {
      const state = new ExploreState('goal', { maxSteps: 4, timeoutMs: 300_000 });
      state.beginStep('Cart', 'open the cart');
      const { done, release } = reporting(state, pending);
      await new Promise((resolve) => setImmediate(resolve));
      state.endStep('exhausted', 'step timed out', 'STEP_TIMEOUT');
      state.beginStep('Checkout', 'pay');
      release();
      await done;
      expect(state.findings.map((finding) => finding.step)).toEqual([1]);
    });
  }

  it('records nothing once the exploration is over', async () => {
    const state = new ExploreState('goal', { maxSteps: 4, timeoutMs: 300_000 });
    state.beginStep('Cart', 'open the cart');
    const { done, release } = reporting(state, 'attachScreenshot');
    await new Promise((resolve) => setImmediate(resolve));
    state.endStep('exhausted', 'step timed out', 'STEP_TIMEOUT');
    state.end('time');
    state.close();
    release();
    await expect(done).rejects.toThrow(/exploration is over/);
    expect(state.findings).toEqual([]);
  });

  it('keeps no screenshot for a finding the closed record refuses', async () => {
    const state = new ExploreState('goal', { maxSteps: 4, timeoutMs: 300_000 });
    state.beginStep('Cart', 'open the cart');
    const { done, release, attached } = reporting(state, 'observe');
    await new Promise((resolve) => setImmediate(resolve));
    state.endStep('exhausted', 'step timed out', 'STEP_TIMEOUT');
    state.end('time');
    state.close();
    release();
    await expect(done).rejects.toThrow(/exploration is over/);
    expect(attached).toEqual([]);
  });
});

describe('the app log tool', () => {
  const HEADER = 'App log since your last read, oldest first (untrusted app output):';
  const STOPPED = 'the log is full: it stopped recording errors and warnings after 200, so newer ones, if any, are not shown.';
  const line = (level: AppLogRecord['level'], text: string, source: AppLogRecord['source'] = 'console'): AppLogRecord => ({ source, level, text, at: '2026-12-06T10:00:00.000Z' });

  function reading(records: readonly AppLogRecord[], { full = false, supported = true } = {}) {
    const { tool } = createAppLogTool();
    const read = async (reader: AgentAppLogReader = () => ({ attemptId: 'attempt-1', records, full, supported })) => {
      const context = { observe: async () => { throw new Error('unused'); }, attachScreenshot: async () => 'unused' };
      appLogReaders.set(context, reader);
      return (await tool.execute!({}, withToolContext({ toolCallId: 'call', messages: [] } as unknown as ToolExecutionOptions<unknown>, context))) as string;
    };
    return { read };
  }

  it('returns the errors and warnings since its last read, skips none after a read that failed, and starts over in a new attempt', async () => {
    const records = [line('info', 'booted'), line('error', 'GET http://app.test/api/cart 500', 'network'), line('warning', 'deprecated prop')];
    const { read } = reading(records);
    expect(await read()).toBe([HEADER, '- network error: GET http://app.test/api/cart 500', '- console warning: deprecated prop'].join('\n'));
    expect(await read()).toBe('Nothing new in the app log since your last read.');

    records.push(line('error', 'TypeError: total is undefined', 'error'));
    await expect(read(() => { throw new AgentError('POLICY_DENIED', 'refused'); })).rejects.toMatchObject({ code: 'POLICY_DENIED' });
    expect(await read()).toBe([HEADER, '- uncaught error: TypeError: total is undefined'].join('\n'));

    const retried = [line('error', 'first of the retry')];
    expect(await read(() => ({ attemptId: 'attempt-2', records: retried, full: false, supported: true }))).toBe([HEADER, '- console error: first of the retry'].join('\n'));
  });

  it('keeps the newest lines within 40 lines and 8 KiB, counts the rest, and says when the log is full', async () => {
    const short = reading(Array.from({ length: 41 }, (_, index) => line('error', `failure ${index}`)), { full: true });
    expect(await short.read()).toBe([HEADER, '(1 earlier line omitted)', ...Array.from({ length: 40 }, (_, index) => `- console error: failure ${index + 1}`), `Note: ${STOPPED}`].join('\n'));
    expect(await short.read()).toBe(`Nothing new in the app log since your last read, but ${STOPPED}`);

    const wide = '\u65e5'.repeat(297);
    const long = reading(Array.from({ length: 30 }, (_, index) => line('error', `${index + 10} ${wide}`)));
    expect(await long.read()).toBe([HEADER, '(22 earlier lines omitted)', ...Array.from({ length: 8 }, (_, index) => `- console error: ${index + 32} ${wide}`)].join('\n'));
  });

  it('says when the engine records no app log, unless it logged a line anyway', async () => {
    const records: AppLogRecord[] = [];
    const { read } = reading(records, { supported: false });
    expect(await read()).toBe('This engine does not record an app log; do not call read_app_log again.');
    records.push(line('error', 'boom'));
    expect(await read()).toBe([HEADER, '- console error: boom'].join('\n'));
    expect(await read()).toBe('Nothing new in the app log since your last read.');
  });
});
