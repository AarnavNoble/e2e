/**
 * A plain call (no structured output) reads one JSON value from the reply
 * text, with or without a code fence around it. The fence's language tag is
 * whatever the model wrote: `json` in any case, or `jsonc`.
 */

import { describe, expect, it } from 'vitest';
import { createModelAdapter } from '@e2e-dev/core/lib/agent/model/sdk';
import type { ModelCall } from '@e2e-dev/core/lib/agent/model/adapter';
import { createScriptedInstance, scriptedResult } from '../helpers/scripted-model.ts';

const call: ModelCall<unknown> = {
  system: 's',
  prompt: 'p',
  schemaName: 'agent-judgment-2',
  schema: undefined,
  validate: (value: unknown) => ({ ok: true as const, value }),
  maxOutputTokens: 64,
  maxInputTokens: 64_000,
  timeoutMs: 10_000,
  signal: new AbortController().signal,
};

/** The value the adapter reads from a reply whose whole text is `text`. */
async function valueOf(text: string): Promise<unknown> {
  const model = createScriptedInstance('fake', 'scripted', async () => scriptedResult([{ type: 'text', text }], 'stop'));
  const adapter = createModelAdapter({ provider: model.provider, id: model.modelId, model });
  return (await adapter.generate(call)).value;
}

describe('plain call reply text', () => {
  it.each([
    ['bare', '{"result":true}'],
    ['untagged fence', '```\n{"result":true}\n```'],
    ['json fence', '```json\n{"result":true}\n```'],
    ['JSON fence', '```JSON\n{"result":true}\n```'],
    ['Json fence', '```Json\n{"result":true}\n```'],
    ['jsonc fence', '```jsonc\n{"result":true}\n```'],
    ['JSON fence with CRLF', '```JSON\r\n{"result":true}\r\n```'],
    ['json fence on one line', '```json {"result":true}```'],
    ['json fence on one line with no space', '```json{"result":true}```'],
    ['jsonc fence on one line with no space', '```jsonc{"result":true}```'],
  ])('reads a %s', async (_name, text) => {
    await expect(valueOf(text)).resolves.toEqual({ result: true });
  });

  it.each([
    ['jsontrue', '```jsontrue```'],
    ['jsoncfalse', '```jsoncfalse```'],
    ['json5', '```json5\n{"result":true}\n```'],
  ])('keeps an unknown %s tag in the body', async (_name, text) => {
    await expect(valueOf(text)).rejects.toMatchObject({ code: 'MODEL_OUTPUT_INVALID' });
  });

  it('refuses a reply that is not one JSON value', async () => {
    await expect(valueOf('```json\n{"result":true}\n```\nDone.')).rejects.toMatchObject({ code: 'MODEL_OUTPUT_INVALID' });
  });
});
