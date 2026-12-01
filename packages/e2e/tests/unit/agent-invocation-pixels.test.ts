/** A judgment's wait for the model-sized pixels ends at its own deadline, not only at the attempt's cancellation. */

import { describe, expect, it, vi } from 'vitest';
import { Invocation, type AgentContext } from '@e2e-dev/core/lib/agent/invocation';
import { Deadline } from '@e2e-dev/core/lib/internal/time';
import { processPng } from '@e2e-dev/util';

// The addon's own call, under core's image module, so the module's wait is what the test holds to its deadline.
vi.mock('@e2e-dev/util', { spy: true });

/** The context `recordPixels` reads: the engine's signal and deadline, and redaction. */
function runtime(signal: AbortSignal): AgentContext {
  return {
    select: () => ({ agentContext: undefined }),
    redact: (text: string) => text,
    engine: { signal, deadline: (timeoutMs: number) => new Deadline(timeoutMs) },
  } as unknown as AgentContext;
}

/** A screenshot too large for the model, so it is resized. */
const OBSERVATION = {
  kind: 'pixels',
  pixels: { data: new Uint8Array(8), mediaType: 'image/png', width: 2000, height: 1000, scale: 1 },
};

describe('Invocation pixels', () => {
  it('fails with STEP_TIMEOUT at its deadline while the resize has not answered', async () => {
    // The resize runs on the addon's pool and never answers.
    vi.mocked(processPng).mockImplementationOnce((() => new Promise(() => undefined)) as unknown as typeof processPng);
    const invocation = new Invocation(runtime(new AbortController().signal), { api: 'agent.assert', task: 'judge', timeoutMs: 50, maxModelCalls: 1, vision: true });
    const recordPixels = (invocation as unknown as { recordPixels(observation: unknown): Promise<void> }).recordPixels.bind(invocation);
    await expect(recordPixels(OBSERVATION)).rejects.toMatchObject({ code: 'STEP_TIMEOUT', message: expect.stringContaining('agent.assert exceeded its 50 ms timeout') });
  });

  it('ends with the attempt\'s cancellation when that comes first', async () => {
    vi.mocked(processPng).mockImplementationOnce((() => new Promise(() => undefined)) as unknown as typeof processPng);
    const attempt = new AbortController();
    const invocation = new Invocation(runtime(attempt.signal), { api: 'agent.assert', task: 'judge', timeoutMs: 60_000, maxModelCalls: 1, vision: true });
    const recordPixels = (invocation as unknown as { recordPixels(observation: unknown): Promise<void> }).recordPixels.bind(invocation);
    setImmediate(() => attempt.abort());
    await expect(recordPixels(OBSERVATION)).rejects.toMatchObject({ code: 'CANCELLED' });
  });
});
