import type { ExecutorActions, StepExecutorContext } from 'e2e';
import { defineTool } from 'e2e/agent';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { activeStep, stepTools, verdictOf } from '../src/tools.ts';
import { cleanups, context, pass, scripted, withTools } from './scripted.ts';

function callsOf(log: () => Record<string, unknown>[], name: string): string[] {
  return log().filter((entry) => entry['call'] === name).map((entry) => JSON.stringify(entry['result']));
}

function listedInput(name: string, json: Record<string, unknown>): Record<string, unknown> {
  const inputSchema = {
    '~standard': {
      version: 1 as const,
      vendor: 'test',
      validate: (value: unknown) => ({ value: value as Record<string, unknown> }),
      jsonSchema: { input: () => json, output: () => json },
    },
  };
  const tool = defineTool({ description: 'Inspects', inputSchema: inputSchema as never, execute: async () => 'done' }, { mutates: false });
  const step = context();
  cleanups.push(step.end);
  const listed = stepTools({ active: undefined, halt: () => undefined }, step.ctx, { [name]: tool }).find((candidate) => candidate.name === name);
  if (listed === undefined) throw new Error(`missing listed tool ${name}`);
  return listed.inputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' });
}

describe('acp tools', () => {
  it('sends the image of a toModelOutput content result beside its text', async () => {
    const chart = defineTool({
      description: 'Charts',
      inputSchema: z.object({}),
      execute: async () => 'drawn',
      toModelOutput: () => ({ type: 'content', value: [{ type: 'text', text: 'the chart' }, { type: 'file', mediaType: 'image/png', data: { type: 'data', data: new Uint8Array([137, 80, 78, 71]) } }] }),
    }, { mutates: false });
    const { executor, log } = scripted([[{ call: 'chart', args: {} }, pass]]);
    const step = context();
    cleanups.push(step.end);
    await expect(executor.runStep(withTools(step.ctx, { chart }))).resolves.toMatchObject({ status: 'passed' });
    const [result] = callsOf(log, 'chart');
    expect(result).toContain('the chart');
    expect(result).toContain('"mimeType":"image/png"');
  });

  it('lists a callable Standard Schema, with an instance in its JSON Schema sent as its toJSON', async () => {
    class Site {
      toJSON() {
        return { type: 'string', format: 'uri' };
      }
    }
    const inputSchema = Object.assign((value: unknown) => value, {
      '~standard': {
        version: 1 as const,
        vendor: 'arktype',
        validate: (value: unknown) => ({ value: value as { site?: string } }),
        jsonSchema: { input: () => ({ type: 'object', properties: { site: new Site() } }), output: () => ({ type: 'object' }) },
      },
    });
    const visit = defineTool({ description: 'Visits', inputSchema: inputSchema as never, execute: async () => 'visited' }, { mutates: false });
    const { executor, log } = scripted([[{ call: 'visit', args: {} }, pass]]);
    const step = context();
    cleanups.push(step.end);
    await expect(executor.runStep(withTools(step.ctx, { visit }))).resolves.toMatchObject({ status: 'passed' });
    const session = log().find((entry) => 'session' in entry)?.['session'] as { schemas: Record<string, { properties: Record<string, Record<string, unknown>> }> };
    expect(session.schemas['visit']?.properties['site']).toEqual({ type: 'string', format: 'uri' });
    expect(callsOf(log, 'visit')[0]).toContain('visited');
  });

  it('lists a tool schema with a counting getter and a proxy without running their code, and fails deep schemas with POLICY_DENIED', () => {
    let ran = 0;
    const counted = <Value>(value: Value): Value => {
      ran += 1;
      return value;
    };
    const getter = Object.defineProperty({ type: 'integer' }, 'minimum', { enumerable: true, get: () => counted(1) });
    const proxy = new Proxy(
      { type: 'string' },
      {
        get: (target, key, receiver) => counted(Reflect.get(target, key, receiver)),
        ownKeys: (target) => counted(Reflect.ownKeys(target)),
        getOwnPropertyDescriptor: (target, key) => counted(Reflect.getOwnPropertyDescriptor(target, key)),
        getPrototypeOf: (target) => counted(Reflect.getPrototypeOf(target)),
      },
    );
    const listed = listedInput('inspect', { type: 'object', properties: { getter, proxy } });
    const properties = listed['properties'] as Record<string, unknown>;
    expect(ran).toBe(0);
    expect(properties['getter']).toBe(getter);
    expect(properties['proxy']).toBe(proxy);

    let deep: Record<string, unknown> = { type: 'string', description: 'deep' };
    for (let level = 0; level < 50_000; level += 1) deep = { type: 'object', properties: { inner: deep } };
    expect(() => listedInput('inspect', deep)).toThrow(
      expect.objectContaining({ code: 'POLICY_DENIED', message: expect.stringContaining('the input schema of tool "inspect" is nested too deep') }),
    );
  });

  it('answers a malformed complete_step with what is wrong with it, and concludes nothing', async () => {
    const { executor, log } = scripted([[{ call: 'complete_step', args: { status: 'maybe', summary: 'unsure' } }, pass]]);
    const step = context();
    cleanups.push(step.end);
    await expect(executor.runStep(step.ctx)).resolves.toEqual({ status: 'passed', summary: 'added' });
    const [refused] = callsOf(log, 'complete_step');
    expect(refused).toContain('invalid input: status');
    expect(refused).toContain('"isError":true');
  });

  it('lists every action and a complete_step with verify from a verify-only first step, refusing the actions while a step only verifies', async () => {
    const step = context({ verbs: ['tap', 'type', 'navigate', 'scroll', 'scrollTo'] });
    cleanups.push(step.end);
    const verifying = { ...step.ctx, verifyOnly: true } as StepExecutorContext;
    const slot = { active: activeStep(verifying, {}), halt: () => undefined };
    const listed = stepTools(slot, verifying, {});
    const run = (name: string, args: Record<string, unknown>) => listed.find((tool) => tool.name === name)!.run(args);
    expect(listed.map((tool) => tool.name)).toEqual(expect.arrayContaining(['tap', 'type', 'navigate', 'complete_step']));
    expect(await run('tap', { target: 'n2' })).toMatchObject({ isError: true, text: expect.stringContaining('only verifies') });
    expect(step.tap).not.toHaveBeenCalled();
    const scroll = vi.fn<ExecutorActions['scroll']>().mockResolvedValue(undefined);
    const scrollTo = vi.fn<ExecutorActions['scrollTo']>().mockResolvedValue(undefined);
    const corrected = { ...step.ctx, actions: { ...step.ctx.actions, scroll, scrollTo } } as StepExecutorContext;
    slot.active = activeStep(corrected, {});
    Object.assign(corrected, { verifyOnly: true });
    for (const [name, args] of [['scroll', { direction: 'down' }], ['scroll_to', { target: 'n2' }]] as const) {
      expect(await run(name, args)).toMatchObject({ isError: true, text: expect.stringContaining('only verifies') });
    }
    expect(scroll).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(slot.active.halted).toBeUndefined();
    expect(await run('observe', {})).toMatchObject({ text: expect.stringContaining('button "Add"') });
    const verify = [{ role: 'button', name: 'Add', check: 'visible' }] as const;
    slot.active = activeStep({ ...step.ctx, recordChecks: () => verify } as StepExecutorContext, {});
    await run('complete_step', { status: 'passed', summary: 'added', verify });
    expect(verdictOf(slot.active)).toEqual({ status: 'passed', summary: 'added', verify });
  });
});
