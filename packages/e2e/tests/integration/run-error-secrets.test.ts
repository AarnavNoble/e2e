import { describe, expect, it } from 'vitest';
import { runProjectWithConfigFile } from '../helpers/run-project.ts';

const SECRET = 'run-error-secret-Qx7W2p';
const MARKER = '<secret:probe>';

const CONFIG = `import type { E2EConfig } from 'e2e';
import { defineEngine } from 'e2e/engine';

const node = { ref: { id: 'n1', revision: '' }, role: 'button', name: 'Go', states: { hidden: false } };

export default {
  targets: [{ name: 'fake', engine: defineEngine({ platform: 'custom',
    name: 'fake', version: '1.0.0', appIdentity: () => 'fake',
    start: async () => ({
      launch: async () => ({
        async observe() { return { location: 'app://fake/Home', root: node, viewport: { width: 100, height: 100 } }; },
        async locate() { return [node]; },
        dispose: async () => undefined,
      }),
      dispose: async () => undefined,
    }),
  }) }],
  workers: 1,
  cache: 'off',
  secrets: { probe: ${JSON.stringify(SECRET)} },
} satisfies E2EConfig;
`;

const THROWS_AT_COLLECTION = `import { test } from 'e2e';

throw new Error('the app echoed ${SECRET}');

test('never runs', async () => {});
`;

const THROWS_IN_BEFORE_ALL = `import { test } from 'e2e';

test.beforeAll(() => {
  throw new Error('the app echoed ${SECRET}');
});

test('never runs', async () => {});
`;

const FACTORY_THROWS_CONFIG = CONFIG.replace('  workers: 1,', `  agents: { default: { tools: { lookup: () => { throw new Error('the app echoed ${SECRET}'); } } } },
  workers: 1,`);

const IDENTITY_SECRET = 'identity-error-secret-Jt4K9m';

const IDENTITY_THROWS_CONFIG = CONFIG.replace(SECRET, IDENTITY_SECRET)
  .replace("appIdentity: () => 'fake'", `appIdentity: () => { throw new Error('the app echoed ${IDENTITY_SECRET}'); }`);

const PASSES = `import { test } from 'e2e';

test('passes', async () => {});
`;

describe('a run-level error', () => {
  it.each([
    ['a collection failure', THROWS_AT_COLLECTION, CONFIG, SECRET],
    ['a beforeAll failure', THROWS_IN_BEFORE_ALL, CONFIG, SECRET],
    ['an agent tool factory failure', PASSES, FACTORY_THROWS_CONFIG, SECRET],
    ["an engine's app identity failure", PASSES, IDENTITY_THROWS_CONFIG, IDENTITY_SECRET],
  ])('redacts the config secrets from %s', async (_name, source, configSource, secret) => {
    const { outcome, project } = await runProjectWithConfigFile(
      { 'tests/boom.e2e.ts': source },
      { appUrl: 'http://127.0.0.1:9/', configSource },
    );
    try {
      const messages = outcome.report.run.errors.map((error) => error.message).join('\n');
      expect(messages).toContain(MARKER);
      expect(JSON.stringify(outcome.report)).not.toContain(secret);
    } finally {
      project.cleanup();
    }
  });
});
