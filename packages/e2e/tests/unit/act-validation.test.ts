import { describe, expect, it } from 'vitest';

import { redactParams, validateActOptions, validateParams } from '@e2e-dev/core/lib/agent/act-validation';
import { templateParams } from '@e2e-dev/core/lib/cache/template';
import { unique } from '@e2e-dev/core/lib/params';
import { ConfigurationError } from '@e2e-dev/core/lib/internal/errors';
import { secretHandle } from '@e2e-dev/core/lib/secrets';

describe('validateActOptions', () => {
  it('accepts the options bag and an absent one', () => {
    expect(() => validateActOptions(undefined, 0)).not.toThrow();
    expect(() =>
      validateActOptions({ params: { plan: 'pro' }, timeout: 1_000, maxSteps: 3, maxModelCalls: 4 }, 0),
    ).not.toThrow();
  });

  it('names the move for the pre-0.8 act(instruction, params) call', () => {
    expect(() => validateActOptions({ name: 'Ada', email: 'ada@example.test' } as never, 0)).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT',
        message:
          'agent.act options has no keys "name", "email"; the values an instruction refers to go under params: act(instruction, { params: { name, email } })',
      }),
    );
  });

  it('takes an onAction function and refuses any other value', () => {
    expect(() => validateActOptions({ onAction: () => undefined }, 0)).not.toThrow();
    expect(() => validateActOptions({ onAction: 'screenshot' } as never, 0)).toThrow('options.onAction must be a function');
  });

  it('takes an onBeforeAction function and refuses any other value', () => {
    expect(() => validateActOptions({ onBeforeAction: async () => undefined }, 0)).not.toThrow();
    expect(() => validateActOptions({ onBeforeAction: 'screenshot' } as never, 0)).toThrow('options.onBeforeAction must be a function');
  });

  it('names schema and vision as capabilities act does not have', () => {
    expect(() => validateActOptions({ schema: {} } as never, 0)).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_CAPABILITY', message: expect.stringMatching(/options\.schema/) }),
    );
    expect(() => validateActOptions({ vision: false } as never, 0)).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_CAPABILITY', message: expect.stringMatching(/takes no vision option/) }),
    );
    expect(() => validateActOptions({ vision: true } as never, 0)).toThrow(ConfigurationError);
  });
});

describe('validateParams', () => {
  it('accepts the same object under two keys and projects it under both', () => {
    const password = secretHandle({ name: 'password', purpose: 'generic-secret' });
    const address = { street: '1 Main St', ref: unique('E2E 42'), password };
    const { projected, secrets, templates } = validateParams({ billing: address, shipping: address, seen: [address] }, 'agent.act');
    const projectedAddress = { street: '1 Main St', ref: 'E2E 42', password: { kind: 'secret', name: 'password', purpose: 'generic-secret' } };
    expect(projected).toEqual({ billing: projectedAddress, shipping: projectedAddress, seen: [projectedAddress] });
    expect([...secrets.keys()]).toEqual(['password']);
    expect(templates).toEqual([
      { pointer: '/billing/ref', value: 'E2E 42' },
      { pointer: '/shipping/ref', value: 'E2E 42' },
      { pointer: '/seen/0/ref', value: 'E2E 42' },
    ]);
  });

  it('refuses params that contain themselves', () => {
    const self: Record<string, unknown> = { name: 'Ada' };
    self['me'] = self;
    expect(() => validateParams(self as never, 'agent.act')).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT', message: 'agent.act params contains a cycle' }),
    );
    const list: unknown[] = [];
    list.push({ list });
    expect(() => validateParams({ list } as never, 'agent.act')).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT', message: 'agent.act params contains a cycle' }),
    );
  });

  it('refuses a shared object that would expand past the size limit before expanding it', () => {
    let tree: Record<string, unknown> = { value: 'x' };
    for (let level = 0; level < 30; level += 1) tree = { left: tree, right: tree };
    const started = performance.now();
    expect(() => validateParams({ tree } as never, 'agent.act')).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT',
        message: 'agent.act params are more than 65536 canonical bytes; the maximum is 65536',
      }),
    );
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it.each([
    ['a long key', () => ({ ['x'.repeat(60_000)]: 1 })],
    ['a long string', () => ({ note: 'x'.repeat(60_000) })],
    ['a long unique() value', () => ({ ref: unique('z'.repeat(60_000)) })],
    ['a sparse array', () => ({ list: Object.assign([], { length: 1_000_000 }) })],
    ['a long Secret name', () => ({ token: secretHandle({ name: 's'.repeat(60_000), purpose: 'generic-secret' }) })],
  ])('counts %s of a shared object against the size limit before expanding it', (_name, make) => {
    const row = make();
    expect(() => validateParams({ rows: Array.from({ length: 1_000 }, () => row) } as never, 'agent.act')).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT',
        message: 'agent.act params are more than 65536 canonical bytes; the maximum is 65536',
      }),
    );
  });

  it('still accepts params just under the size limit', () => {
    expect(() => validateParams({ note: 'x'.repeat(65_520) }, 'agent.act')).not.toThrow();
    expect(() => validateParams({ note: 'é'.repeat(30_000) }, 'agent.act')).not.toThrow();
  });

  it('refuses params nested past the depth limit while projecting them', () => {
    // Deep enough that projecting it whole would overflow the stack before the later depth check.
    let deep: Record<string, unknown> = { value: 'x' };
    for (let level = 0; level < 20_000; level += 1) deep = { deep };
    expect(() => validateParams(deep as never, 'agent.act')).toThrow(
      expect.objectContaining({ code: 'INVALID_ARGUMENT', message: 'agent.act params exceeds 32 levels of nesting' }),
    );
  });
});

describe('redactParams', () => {
  const SECRET = 'sk_param_4Rt9Zq';
  const redact = (text: string) => text.replaceAll(SECRET, '<secret:probe>');

  it('redacts keys and leaves and moves unique() templates with their leaves, so the cache key slots them', () => {
    const { projected, templates } = validateParams({
      note: SECRET,
      [`account ${SECRET}`]: { name: unique(`E2E ${SECRET} 42`), tags: [SECRET, 7] },
    }, 'agent.act');
    expect(templates).toEqual([{ pointer: `/account ${SECRET}/name`, value: `E2E ${SECRET} 42` }]);
    const redacted = redactParams(projected!, templates, redact, 'agent.act');
    expect(redacted.params).toEqual({
      note: '<secret:probe>',
      'account <secret:probe>': { name: 'E2E <secret:probe> 42', tags: ['<secret:probe>', 7] },
    });
    expect(redacted.templates).toEqual([{ pointer: '/account <secret:probe>/name', value: 'E2E <secret:probe> 42' }]);
    expect(templateParams(redacted.params, redacted.templates)).toEqual({
      note: '<secret:probe>',
      'account <secret:probe>': { name: '{{param:/account <secret:probe>/name}}', tags: ['<secret:probe>', 7] },
    });
  });

  it('keeps a __proto__ key as an own property', () => {
    const { projected, templates } = validateParams(JSON.parse(`{"__proto__":"${SECRET}","note":"x"}`) as Record<string, string>, 'agent.act');
    const redacted = redactParams(projected!, templates, redact, 'agent.act');
    expect(Object.hasOwn(redacted.params, '__proto__')).toBe(true);
    expect(JSON.stringify(redacted.params)).toBe('{"__proto__":"<secret:probe>","note":"x"}');
  });

  it('refuses two keys that redact alike instead of dropping one', () => {
    const { projected, templates } = validateParams({ nested: { [`id ${SECRET}`]: 1, 'id <secret:probe>': 2 } }, 'agent.act');
    expect(() => redactParams(projected!, templates, redact, 'agent.act')).toThrow(
      expect.objectContaining({
        code: 'INVALID_ARGUMENT',
        message: 'agent.act params has two keys that read "id <secret:probe>" once secret values are redacted; a key cannot be told apart by a secret',
      }),
    );
  });
});
