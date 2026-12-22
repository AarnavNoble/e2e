
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createProject, listExisting, runExistingWithConfigFile, type FixtureProject } from '../helpers/run-project.ts';
import { assertValidReport } from '../helpers/report-schema.ts';

const CLI = fileURLToPath(new URL('../../dist/cli/bin.js', import.meta.url));
const projects: FixtureProject[] = [];

afterEach(() => {
  for (const created of projects.splice(0)) created.cleanup();
});

const test = (title: string, options = ''): string =>
  `import { test } from 'e2e';\ntest(${JSON.stringify(title)}, ${options === '' ? '' : `${options}, `}async () => {});\n`;

const FILES = {
  'tests/api/users.e2e.ts': test('api users'),
  'tests/ui/home.e2e.ts': test('ui home'),
  'api-only/health.e2e.ts': test('api health'),
};

const fakeTarget = (name: string, extra = ''): string =>
  `{ name: '${name}', engine: createFakeEngine({ storage: true }).engine${extra} }`;

const configSource = (targets: readonly string[], extra = ''): string => `import type { E2EConfig } from 'e2e';
import { createFakeEngine } from '../../helpers/fake-engine.ts';

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [${targets.join(', ')}],
  workers: 1,
  cache: 'off',${extra}
} satisfies E2EConfig;
`;

const SETUP = "import { test } from 'e2e';\ntest.setup('sign in', { sessions: ['member'] }, async ({ session }) => { await session.save('member'); });\n";

const SPLIT = [
  fakeTarget('api', ", tests: ['tests/api/**/*.e2e.ts', 'api-only/**/*.e2e.ts']"),
  fakeTarget('ui', ", tests: ['tests/**/*.e2e.ts', '!tests/api/**']"),
  fakeTarget('all'),
];

function runPairs(pairs: readonly { readonly target: string; readonly title: string; readonly disposition: string }[]): string[][] {
  return pairs.filter((pair) => pair.disposition === 'run').map((pair) => [pair.target, pair.title]).toSorted((a, b) => a.join().localeCompare(b.join()));
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('E2E_') && !['CI', 'GITHUB_ACTIONS', 'APP_URL'].includes(name)));
  return { ...env, CI: '' };
}

function cli(dir: string, args: readonly string[], overrides: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd: dir, env: { ...cleanEnv(), ...overrides }, encoding: 'utf8' });
}

function runIt(created: FixtureProject, runOptions: Parameters<typeof runExistingWithConfigFile>[1]['runOptions'] = {}) {
  return runExistingWithConfigFile(created, { runOptions: { env: cleanEnv(), ...runOptions } });
}

const failsUntil = (title: string, marker: string): string =>
  `import { existsSync } from 'node:fs';\nimport { test } from 'e2e';\ntest(${JSON.stringify(title)}, async () => { if (!existsSync(new URL('./${marker}', import.meta.url))) throw new Error('not yet'); });\n`;

function project(files: Readonly<Record<string, string>>): FixtureProject {
  const created = createProject(files);
  projects.push(created);
  return created;
}

describe('a target with its own tests', () => {
  it('lists each test only on the targets whose globs match its file, and a target without tests on the config globs', async () => {
    const created = project({ ...FILES, 'e2e.config.ts': configSource(SPLIT) });
    const { pairs } = await listExisting(created, { env: cleanEnv() });
    expect(pairs.map((pair) => [pair.target, pair.title, pair.disposition]).toSorted((a, b) => a.join().localeCompare(b.join()))).toEqual([
      ['all', 'api users', 'run'],
      ['all', 'ui home', 'run'],
      ['api', 'api health', 'run'],
      ['api', 'api users', 'run'],
      ['ui', 'ui home', 'run'],
    ]);
  });

  it('keeps pairing every test with each target on the config globs (guard: as on main)', async () => {
    const created = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('one'), fakeTarget('two')]) });
    const { pairs } = await listExisting(created, { env: cleanEnv() });
    expect(runPairs(pairs)).toEqual([
      ['one', 'api users'],
      ['one', 'ui home'],
      ['two', 'api users'],
      ['two', 'ui home'],
    ]);
  });

  it('runs exactly the pairs list shows, in the report too', async () => {
    const created = project({ ...FILES, 'e2e.config.ts': configSource(SPLIT) });
    const outcome = await runIt(created);
    expect(outcome.report.run.errors).toEqual([]);
    expect(outcome.exitCode).toBe(0);
    expect(outcome.results.map((result) => [result.target.name, result.test.title, result.status]).toSorted((a, b) => a.join().localeCompare(b.join()))).toEqual([
      ['all', 'api users', 'passed'],
      ['all', 'ui home', 'passed'],
      ['api', 'api health', 'passed'],
      ['api', 'api users', 'passed'],
      ['ui', 'ui home', 'passed'],
    ]);
  });

  it('narrows a positional to the targets that match the file it names', async () => {
    const created = project({ ...FILES, 'e2e.config.ts': configSource(SPLIT) });
    const { pairs } = await listExisting(created, { env: cleanEnv(), files: ['tests/api/users.e2e.ts'] });
    expect(runPairs(pairs)).toEqual([['all', 'api users'], ['api', 'api users']]);
  });

  it('keeps the failures of the targets --target left out for the next --last-failed', async () => {
    const created = project({
      'tests/api/a.e2e.ts': failsUntil('api a', 'fixed'),
      'tests/ui/u.e2e.ts': failsUntil('ui u', 'never'),
      'e2e.config.ts': configSource(SPLIT.slice(0, 2)),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'tests/api/fixed'), '');
    const narrowed = await runIt(created, { lastFailed: true, targetIds: ['api'] });
    expect(narrowed.exitCode).toBe(0);
    expect(narrowed.report.run.carried?.results.map((result) => [result.targetId, result.titlePath.join(' > '), result.status])).toEqual([['ui', 'ui u', 'failed']]);
    const rerun = await runIt(created, { lastFailed: true });
    expect(rerun.report.run.errors).toEqual([]);
    expect(rerun.results.filter((result) => result.selected !== false).map((result) => [result.target.name, result.test.title, result.status])).toEqual([['ui', 'ui u', 'failed']]);
  });

  it('carries no failure for a target whose globs no longer find the file', async () => {
    const created = project({
      'tests/api/a.e2e.ts': failsUntil('api a', 'never'),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('ui')]),
    });
    expect((await runIt(created)).results.map((result) => [result.target.name, result.status])).toEqual([['api', 'failed'], ['ui', 'failed']]);
    writeFileSync(path.join(created.dir, 'e2e.config.ts'), configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('ui', ", tests: ['tests/**/*.e2e.ts', '!tests/api/**']")]));
    const rerun = await runIt(created, { lastFailed: true });
    expect(rerun.results.map((result) => [result.target.name, result.status])).toEqual([['api', 'failed']]);
    expect(rerun.report.run.carried?.results.map((result) => result.targetId) ?? []).toEqual([]);
  });

  it('refuses a session consumer whose setup file no target matches', async () => {
    const created = project({
      'tests/setup/auth.e2e.ts': SETUP,
      'tests/api/users.e2e.ts': test('api users', "{ session: 'member' }"),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'")]),
    });
    const outcome = await runIt(created);
    expect(outcome.exitCode).toBe(2);
    expect(outcome.report.run.errors.map((error) => error.message).join('\n')).toContain(
      'no setup test produces it; no collected setup test declares a session',
    );
  });

  it('refuses a session consumer whose setup file only another target matches', async () => {
    const created = project({
      'tests/setup/auth.e2e.ts': SETUP,
      'tests/api/users.e2e.ts': test('api users', "{ session: 'member' }"),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('ui', ", tests: 'tests/setup/*.e2e.ts'")]),
    });
    const outcome = await runIt(created);
    expect(outcome.exitCode).toBe(2);
    expect(outcome.report.run.errors.map((error) => error.message).join('\n')).toContain(
      'test "api users" in tests/api/users.e2e.ts consumes session "member" on target "api", but its setup test "sign in" is in tests/setup/auth.e2e.ts, which the target\'s tests globs do not match; add tests/setup/auth.e2e.ts to target "api" tests',
    );
  });

  it('names the session a second context starts from when its setup file is the one the target leaves out', async () => {
    const errorsOf = async (files: Readonly<Record<string, string>>, targets: readonly string[]): Promise<string> =>
      (await runIt(project({ ...files, 'e2e.config.ts': configSource(targets) }))).report.run.errors.map((error) => error.message).join('\n');
    const consumer = test('api users', "{ session: 'member', sessions: ['reviewer'] }");
    const reviewer = SETUP.replaceAll('member', 'reviewer').replace('sign in', 'reviewer signs in');
    expect(
      await errorsOf(
        { 'tests/setup/auth.e2e.ts': SETUP, 'tests/setup/reviewer.e2e.ts': reviewer, 'tests/api/users.e2e.ts': consumer },
        [fakeTarget('api', ", tests: ['tests/api/**/*.e2e.ts', 'tests/setup/auth.e2e.ts']"), fakeTarget('ui', ", tests: 'tests/setup/*.e2e.ts'")],
      ),
    ).toContain('consumes session "reviewer" on target "api", but its setup test "reviewer signs in" is in tests/setup/reviewer.e2e.ts, which the target\'s tests globs do not match');
    expect(
      await errorsOf({ 'tests/setup/auth.e2e.ts': SETUP, 'tests/api/users.e2e.ts': consumer }, [fakeTarget('api', ", tests: ['tests/api/**/*.e2e.ts', 'tests/setup/auth.e2e.ts']")]),
    ).toContain('consumes session "reviewer" but no setup test produces it; setup tests declare "member"');
  });

  it('runs the setup when the target matches its file', async () => {
    const created = project({
      'tests/setup/auth.e2e.ts': SETUP,
      'tests/api/users.e2e.ts': test('api users', "{ session: 'member' }"),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: ['tests/api/**/*.e2e.ts', 'tests/setup/*.e2e.ts']")]),
    });
    const outcome = await runIt(created);
    expect(outcome.report.run.errors).toEqual([]);
    expect(outcome.results.filter((result) => result.status === 'passed').map((result) => result.test.title).toSorted()).toEqual(['api users', 'sign in']);
  });

  it('runs the busy target beside one whose globs find no file, with a notice naming that target', async () => {
    const created = project({
      ...FILES,
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('idle', ", tests: 'nowhere/**/*.e2e.ts'")]),
    });
    const notices: string[] = [];
    const outcome = await runIt(created, { onEvent: (event) => { if (event.type === 'notice') notices.push(`${event.source.kind} ${event.level}: ${event.message}`); } });
    expect(notices).toContain('run warning: target "idle" has no matching tests');
    expect(notices.filter((message) => message.includes('has no matching tests'))).toHaveLength(1);
    expect(outcome.report.run.errors).toEqual([]);
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.run.targets.map((target) => target.id)).toEqual(['api', 'idle']);
    expect(outcome.results.map((result) => [result.target.name, result.test.title, result.status])).toEqual([['api', 'api users', 'passed']]);
  });

  it('refuses one session name produced by two targets\' own setup files, naming the rule', async () => {
    const created = project({
      'tests/admin/setup.e2e.ts': SETUP,
      'tests/shop/setup.e2e.ts': SETUP,
      'e2e.config.ts': configSource([fakeTarget('admin', ", tests: 'tests/admin/**/*.e2e.ts'"), fakeTarget('shop', ", tests: 'tests/shop/**/*.e2e.ts'")]),
    });
    await expect(listExisting(created, { env: cleanEnv() })).rejects.toThrow(
      'session "member" has duplicate producers: setup::tests/admin/setup.e2e.ts::sign%20in and setup::tests/shop/setup.e2e.ts::sign%20in; a session name is one setup test\'s in the whole config, also across targets with their own tests, so name the two apart',
    );
  });

  it('refuses a target tests entry that is not a glob, naming the target', async () => {
    const number = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('api', ', tests: 5')]) });
    await expect(listExisting(number, { env: cleanEnv() })).rejects.toThrow(/target "api" tests must be a glob or a list of globs/);
    const exclusions = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('api', ", tests: ['!tests/ui/**']")]) });
    await expect(listExisting(exclusions, { env: cleanEnv() })).rejects.toThrow(/target "api" tests has only "!" exclusions/);
  });

  it('takes a .only on a test only an unselected target runs as one the run did not name; a broken import fails the run, as on main', async () => {
    const focused = project({
      ...FILES,
      'tests/ui/focus.e2e.ts': "import { test } from 'e2e';\ntest.only('ui focused', async () => {});\n",
      'e2e.config.ts': configSource(SPLIT.slice(0, 2)),
    });
    await expect(listExisting(focused, { env: cleanEnv(), targets: ['api'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['api', 'api health'], ['api', 'api users']]);
    await expect(listExisting(focused, { env: { ...cleanEnv(), CI: 'true' }, targets: ['api'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['api', 'api health'], ['api', 'api users']]);
    const broken = project({
      ...FILES,
      'tests/ui/broken.e2e.ts': "import { test } from 'e2e';\nthrow new Error('half-written ui spec');\n",
      'e2e.config.ts': configSource(SPLIT.slice(0, 2)),
    });
    const api = await runIt(broken, { targetIds: ['api'] });
    expect(api.report.run.errors.map((error) => [error.code, error.message.includes('tests/ui/broken.e2e.ts')])).toEqual([['COLLECTION_ERROR', true]]);
  });

  it('runs on a target only the tests its grep takes and its grepInvert leaves, setups kept, with --grep filtering further', async () => {
    const created = project({
      ...FILES,
      'tests/setup/auth.e2e.ts': SETUP,
      'tests/ui/account.e2e.ts': test('ui account', "{ session: 'member' }"),
      'e2e.config.ts': configSource([fakeTarget('smoke', ', grep: [/home/, /account/, /users/], grepInvert: /users/'), fakeTarget('all')]),
    });
    const listing = listExisting(created, { env: cleanEnv() });
    await expect(listing.then(({ pairs }) => runPairs(pairs).filter(([target]) => target === 'smoke'))).resolves.toEqual([['smoke', 'sign in'], ['smoke', 'ui account'], ['smoke', 'ui home']]);
    const { pairs } = await listing;
    expect(runPairs(pairs).filter(([target]) => target === 'all')).toEqual([['all', 'api users'], ['all', 'sign in'], ['all', 'ui account'], ['all', 'ui home']]);
    const narrowed = await listExisting(created, { env: cleanEnv(), grep: [/home/], targets: ['smoke'] });
    expect(runPairs(narrowed.pairs)).toEqual([['smoke', 'ui home']]);
    const outcome = await runIt(created, { targetIds: ['smoke'] });
    expect(outcome.report.run.errors).toEqual([]);
    expect(outcome.results.filter((result) => result.status === 'passed').map((result) => result.test.title).toSorted()).toEqual(['sign in', 'ui account', 'ui home']);
  });

  it('keeps a serial group whole on a target whose grep takes one member, as --grep does', async () => {
    const created = project({
      'tests/flow.e2e.ts': `import { test } from 'e2e';
let initialized = false;
test.describe('flow', { serial: true }, () => {
  test('step a', async () => { initialized = true; });
  test('step b', async () => { if (!initialized) throw new Error('step a did not run'); });
});
test('other', async () => {});
`,
      'e2e.config.ts': configSource([fakeTarget('g', ', grep: /step b/')]),
    });
    await expect(listExisting(created, { env: cleanEnv() }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['g', 'step a'], ['g', 'step b']]);
    const outcome = await runIt(created);
    expect(outcome.report.run.errors).toEqual([]);
    expect(outcome.results.map((result) => [result.test.title, result.status])).toEqual([['step a', 'passed'], ['step b', 'passed']]);
  });

  it('takes a .only on a test the target\'s grep keeps off as one the run did not name', async () => {
    const created = project({
      'tests/a.e2e.ts': "import { test } from 'e2e';\ntest('smoke login', async () => {});\ntest.only('slow export', async () => {});\n",
      'e2e.config.ts': configSource([fakeTarget('smoke', ', grep: /smoke/'), fakeTarget('all')]),
    });
    await expect(listExisting(created, { env: cleanEnv(), targets: ['smoke'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['smoke', 'smoke login']]);
    await expect(listExisting(created, { env: { ...cleanEnv(), CI: 'true' }, targets: ['smoke'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['smoke', 'smoke login']]);
    await expect(listExisting(created, { env: { ...cleanEnv(), CI: 'true' }, targets: ['all'] })).rejects.toThrow(/\.only is rejected in CI/);
  });

  it('focuses a describe.only on a target whose grep keeps its inner test.only off, as a test the lines leave out', async () => {
    const created = project({
      'tests/a.e2e.ts': "import { test } from 'e2e';\ntest.describe.only('checkout', () => {\n  test('smoke pays', async () => {});\n  test.only('slow export', async () => {});\n});\ntest('smoke outside', async () => {});\n",
      'e2e.config.ts': configSource([fakeTarget('smoke', ', grep: /smoke/'), fakeTarget('all')]),
    });
    await expect(listExisting(created, { env: cleanEnv(), targets: ['smoke'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['smoke', 'smoke pays']]);
    await expect(listExisting(created, { env: { ...cleanEnv(), CI: 'true' }, targets: ['smoke'] })).rejects.toThrow('.only is rejected in CI: tests/a.e2e.ts::checkout::smoke%20pays');
    await expect(listExisting(created, { env: cleanEnv(), targets: ['all'] }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['all', 'slow export']]);
  });

  it('counts the tests no selected target runs when none is runnable, by the setting that leaves them out', async () => {
    const created = project({
      'tests/api/a.e2e.ts': test('api a'),
      'tests/api/x.e2e.ts': test('other x'),
      'tests/ui/u.e2e.ts': failsUntil('ui u', 'never'),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts', grep: /api/"), fakeTarget('ui', ", tests: ['tests/**/*.e2e.ts', '!tests/api/**']")]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    const narrowed = cli(created.dir, ['list', '--last-failed', '--target', 'api']);
    expect(narrowed.status).toBe(2);
    expect(narrowed.stderr).toContain(
      'NO_TESTS: 3 tests were collected but none is runnable: 1 did not fail in the last run, 1 left out by the grep or grepInvert of target "api", 1 in files outside the tests globs of target "api"',
    );
  });

  it('lets a serial member the target grep keeps off run only beside one it takes, so the CLI filters still leave the group out', async () => {
    const created = project({
      'tests/flow.e2e.ts': "import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n  test('step a', async () => {});\n  test('step b', { tags: ['slow'] }, async () => {});\n});\n",
      'e2e.config.ts': configSource([fakeTarget('g', ', grep: /step b/')]),
    });
    await expect(listExisting(created, { env: cleanEnv() }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([['g', 'step a'], ['g', 'step b']]);
    for (const args of [['list', '--exclude-tag', 'slow'], ['list', '--grep-invert', 'step b']]) {
      const result = cli(created.dir, args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('NO_TESTS');
    }
    const left = await listExisting(created, { env: cleanEnv(), excludeTags: ['slow'], passWithNoTests: true });
    expect(left.pairs.map((pair) => [pair.title, pair.disposition])).toEqual([['step b', 'filtered']]);
  });

  it('notes a target whose globs find only setup files as one that runs no test', async () => {
    const created = project({
      ...FILES,
      'tests/setup/auth.e2e.ts': SETUP,
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('auth', ", tests: 'tests/setup/*.e2e.ts'")]),
    });
    const notices: string[] = [];
    const outcome = await runIt(created, { onEvent: (event) => { if (event.type === 'notice') notices.push(event.message); } });
    expect(outcome.exitCode).toBe(0);
    expect(notices).toContain('target "auth" has no matching tests');
  });

  it('notes nothing when the config globs find no test across any target, as on main', async () => {
    const created = project({ 'e2e.config.ts': configSource([fakeTarget('a'), fakeTarget('b')]) });
    const notices: string[] = [];
    const outcome = await runIt(created, { passWithNoTests: true, onEvent: (event) => { if (event.type === 'notice') notices.push(event.message); } });
    expect(outcome.exitCode).toBe(0);
    expect(notices.filter((message) => message.includes('has no matching tests'))).toEqual([]);
  });

  it('matches a frozen or a global RegExp in grep the same on every test', async () => {
    const created = project({
      ...FILES,
      'e2e.config.ts': configSource([fakeTarget('frozen', ', grep: Object.freeze(/users|home/)'), fakeTarget('global', ', grep: /users|home/g')]),
    });
    await expect(listExisting(created, { env: cleanEnv() }).then(({ pairs }) => runPairs(pairs))).resolves.toEqual([
      ['frozen', 'api users'],
      ['frozen', 'ui home'],
      ['global', 'api users'],
      ['global', 'ui home'],
    ]);
  });

  it("keeps main's reason for a file with setup tests only, and counts target grepInvert exclusions", () => {
    const setupOnly = project({ 'tests/setup-only.e2e.ts': SETUP, 'e2e.config.ts': configSource([fakeTarget('api')]) });
    const listed = cli(setupOnly.dir, ['list']);
    expect(listed.stderr).toContain('1 setup tests, which run only for the sessions selected tests need');
    expect(listed.stderr).not.toContain('registered no tests');
    const inverted = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('api', ', grepInvert: /./')]) });
    expect(cli(inverted.dir, ['list']).stderr).toContain('left out by the grep or grepInvert of target "api"');
  });

  it('refuses a target grep that is not a RegExp, naming the target', async () => {
    const created = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('api', ", grep: 'users'")]) });
    await expect(listExisting(created, { env: cleanEnv() })).rejects.toThrow('target "api" grep must be a RegExp or a non-empty list of RegExps, got "users"');
    const empty = project({ ...FILES, 'e2e.config.ts': configSource([fakeTarget('api', ', grepInvert: []')]) });
    await expect(listExisting(empty, { env: cleanEnv() })).rejects.toThrow('target "api" grepInvert must be a RegExp or a non-empty list of RegExps');
  });

  it("says a target's grep matches nothing, notes it in a run, and stops carrying a failure its grep now keeps off", async () => {
    const created = project({
      'tests/a.e2e.ts': failsUntil('api a', 'never'),
      'e2e.config.ts': configSource([fakeTarget('api'), fakeTarget('ui')]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'e2e.config.ts'), configSource([fakeTarget('api'), fakeTarget('ui', ', grep: /nothing/')]));
    const listed = cli(created.dir, ['list', '--target', 'ui']);
    expect(listed.stderr).toContain('left out by the grep or grepInvert of target "ui"');
    const notices: string[] = [];
    const rerun = await runIt(created, { lastFailed: true, onEvent: (event) => { if (event.type === 'notice') notices.push(event.message); } });
    expect(notices).toContain('target "ui" has no matching tests');
    expect(rerun.results.map((result) => [result.target.name, result.status])).toEqual([['api', 'failed']]);
    expect(rerun.report.run.carried?.results.map((result) => result.targetId) ?? []).toEqual([]);
  });

  it('drops a retired serial sibling from the folded group once the group is skipped', async () => {
    const flow = (skip: boolean): string => `import { test } from 'e2e';
test.describe('flow', { serial: true${skip ? ', skip: true' : ''} }, () => {
  test('smoke', async () => { test.skip('later'); });
  test('prepare', async () => { throw new Error('boom'); });
});
`;
    const created = project({ 'tests/flow.e2e.ts': flow(false), 'e2e.config.ts': configSource([fakeTarget('g', ', grep: /smoke/')]) });
    expect((await runIt(created)).results.map((result) => [result.test.title, result.status])).toEqual([['smoke', 'skipped'], ['prepare', 'failed']]);
    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(true));
    const rerun = await runIt(created, { lastFailed: true, passWithNoTests: true });
    expect(rerun.report.run.errors).toEqual([]);
    expect(rerun.report.run.carried?.results ?? []).toEqual([]);
    const folded = JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')) as {
      run: { status: string; serialGroups: { memberTestIds: string[]; attempts: { members: { status: string }[] }[] }[] };
    };
    expect(folded.run.status).toBe('passed');
    expect(folded.run.serialGroups.flatMap((group) => group.attempts.flatMap((attempt) => attempt.members.map((member) => member.status)))).not.toContain('failed');
    expect(folded.run.serialGroups.map((group) => group.memberTestIds.length)).toEqual([1]);
    assertValidReport(folded);
  });

  it('keeps a folded serial group valid once its last member in the group is deleted and a former member moved out', async () => {
    const passes = "test('a', async () => {});";
    const fails = "test('b', async () => { throw new Error('boom'); });";
    const serial = (body: string): string => `test.describe('flow', { serial: true }, () => {\n  ${body}\n});\n`;
    const plain = `test.describe('flow', () => {\n  ${passes}\n});\n`;
    const write = (body: string): void => writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), `import { test } from 'e2e';\n${body}`);
    const created = project({ 'tests/flow.e2e.ts': `import { test } from 'e2e';\n${serial(`${passes}\n  ${fails}`)}`, 'e2e.config.ts': configSource([fakeTarget('g')]) });
    expect((await runIt(created)).exitCode).toBe(1);
    write(`${plain}${serial(fails)}`);
    expect((await runIt(created, { lastFailed: true })).exitCode).toBe(1);
    write(plain);
    expect((await runIt(created, { lastFailed: true, passWithNoTests: true })).exitCode).toBe(0);
    assertValidReport(JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')));
  });

  it('drops a folded serial attempt a deleted member leaves empty, so the report stays valid', async () => {
    const flow = (...members: string[]): string =>
      `import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n${members.map((member) => `  ${member}\n`).join('')}});\n`;
    const passes = "test('b', async () => {});";
    const fails = "test('a', async () => { throw new Error('boom'); });";
    const created = project({ 'tests/flow.e2e.ts': flow(fails), 'e2e.config.ts': configSource([fakeTarget('g')]) });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes, fails));
    expect((await runIt(created, { lastFailed: true })).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes));
    expect((await runIt(created, { lastFailed: true, passWithNoTests: true })).exitCode).toBe(0);
    const folded = JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')) as {
      run: { serialGroups: { attempts: { index: number; members: { status: string }[] }[] }[] };
    };
    assertValidReport(folded);
    expect(folded.run.serialGroups.flatMap((group) => group.attempts.map((attempt) => [attempt.index, attempt.members.map((member) => member.status)]))).toEqual([[1, ['passed']]]);
  });

  it('refuses an output over the default tests glob when every target sets its own tests, and keeps the test files there', () => {
    const kept = 'tests/results/keep.e2e.ts';
    const created = project({
      'live/a.e2e.ts': test('live'),
      [kept]: test('keep'),
      'e2e.config.ts': configSource([fakeTarget('web', ", tests: 'live/**/*.e2e.ts'")], "output: 'tests',"),
    });
    const run = cli(created.dir, ['run']);
    expect(run.status).toBe(2);
    expect(run.stdout + run.stderr).toContain('INVALID_CONFIG');
    expect(existsSync(path.join(created.dir, kept))).toBe(true);
  });

  it("drops a retired serial member's failure and artifacts from the attempt it shared", async () => {
    const flow = (...members: string[]): string =>
      `import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n${members.join('\n')}\n});\n`;
    const passes = "test('a', async () => {});";
    const fails = "test('b', async () => { throw new Error('failed b'); });";
    const created = project({ 'tests/flow.e2e.ts': flow(passes, fails), 'e2e.config.ts': configSource([fakeTarget('g')]) });
    const first = await runIt(created);
    expect(first.exitCode).toBe(1);
    const [attempt] = first.report.run.serialGroups.flatMap((group) => group.attempts);
    const retired = attempt?.members.find((member) => member.status === 'failed');
    expect(attempt?.artifacts.filter((artifact) => artifact.id.startsWith(`${retired?.id}:`))).not.toEqual([]);

    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes));
    expect((await runIt(created, { lastFailed: true, passWithNoTests: true })).exitCode).toBe(0);
    const text = readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8');
    const folded = JSON.parse(text) as typeof first.report;
    assertValidReport(folded);
    const [group] = folded.run.serialGroups;
    expect(group?.status).toBe('passed');
    expect(group?.attempts.map((kept) => [kept.status, kept.error, kept.members.map((member) => member.status)])).toEqual([['passed', undefined, ['passed']]]);
    expect(text).not.toContain('failed b');
    expect(text).not.toContain(`${retired?.id}:`);
  });

  it('counts a remaining serial member with its group once the member that made both flaky retires', async () => {
    const flow = (...members: string[]): string =>
      `import { existsSync, writeFileSync } from 'node:fs';\nimport { test } from 'e2e';\ntest.describe('flow', { serial: true, retries: 1 }, () => {\n${members.join('\n')}\n});\n`;
    const passes = "test('a', async () => {});";
    const failsOnce =
      "test('b', async () => { const ran = new URL('./ran', import.meta.url); if (!existsSync(ran)) { writeFileSync(ran, ''); throw new Error('failed b'); } });";
    const created = project({ 'tests/flow.e2e.ts': flow(passes, failsOnce), 'e2e.config.ts': configSource([fakeTarget('g')]) });
    expect((await runIt(created)).report.run.summary).toMatchObject({ flaky: 2 });

    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes));
    await runIt(created, { lastFailed: true, passWithNoTests: true });
    const folded = JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')) as Awaited<ReturnType<typeof runIt>>['report'];
    assertValidReport(folded);
    expect(folded.run.serialGroups.map((group) => group.status)).toEqual(['passed']);
    expect(folded.run.results.map((result) => result.status)).toEqual(['passed']);
    expect(folded.run.summary).toMatchObject({ passed: 1, flaky: 0 });
  });

  it('drops a retired serial member the last rerun filtered out, and keeps the filtered member still there', async () => {
    const flow = (...members: string[]): string =>
      `import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n${members.join('\n')}\n});\n`;
    const passes = "test('a', async () => {});";
    const stays = "test('c', async () => {});";
    const fails = "test('b', async () => { throw new Error('failed b'); });";
    const created = project({
      'tests/flow.e2e.ts': flow(passes, stays, fails),
      'tests/other.e2e.ts': "import { test } from 'e2e';\ntest('other', async () => { throw new Error('failed other'); });\n",
      'e2e.config.ts': configSource([fakeTarget('g')]),
    });
    await runIt(created);
    const rerun = { lastFailed: true, grep: [/other/] };
    const before = await runIt(created, rerun);
    expect(before.report.run.carried?.serialGroups.map((group) => group.memberTestIds.length)).toEqual([3]);

    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(stays, fails));
    const after = await runIt(created, rerun);
    assertValidReport(after.report);
    expect(after.report.run.carried?.serialGroups.map((group) => [group.memberTestIds.length, group.attempts.flatMap((attempt) => attempt.members.map((member) => member.status))])).toEqual([[2, ['passed', 'failed']]]);
  });

  it('keeps the attempt failed when a retired serial member is why a remaining one never ran, without its artifacts', async () => {
    const flow = (...members: string[]): string =>
      `import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n${members.join('\n')}\n});\n`;
    const passes = "test('a', async () => {});";
    const fails = "test('b', async () => { throw new Error('failed b'); });";
    const blocked = "test('c', async () => {});";
    const created = project({ 'tests/flow.e2e.ts': flow(passes, fails, blocked), 'e2e.config.ts': configSource([fakeTarget('g')]) });
    const first = await runIt(created);
    const retired = first.report.run.serialGroups[0]?.attempts[0]?.members.find((member) => member.status === 'failed');
    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes, blocked));
    expect((await runIt(created, { lastFailed: true })).exitCode).toBe(0);
    const text = readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8');
    const folded = JSON.parse(text) as typeof first.report;
    assertValidReport(folded);
    expect(folded.run.serialGroups.flatMap((group) => group.attempts.map((kept) => [kept.status, kept.error?.message, kept.members.map((member) => member.status)]))).toEqual([
      ['failed', 'failed b', ['passed', 'skipped']],
      ['passed', undefined, ['passed', 'passed']],
    ]);
    expect(text).not.toContain(`${retired?.id}:`);
  });

  it('carries a serial group without its retired member when the rerun leaves the remaining one owed', async () => {
    const flow = (...members: string[]): string =>
      `import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n${members.join('\n')}\n});\ntest('other', async () => { throw new Error('failed other'); });\n`;
    const passes = "test('a', async () => {});";
    const fails = "test('b', async () => { throw new Error('failed b'); });";
    const blocked = "test('c', async () => {});";
    const created = project({ 'tests/flow.e2e.ts': flow(passes, fails, blocked), 'e2e.config.ts': configSource([fakeTarget('g')]) });
    const first = await runIt(created);
    const retired = first.report.run.serialGroups[0]?.attempts[0]?.members.find((member) => member.status === 'failed');
    writeFileSync(path.join(created.dir, 'tests/flow.e2e.ts'), flow(passes, blocked));
    const rerun = await runIt(created, { lastFailed: true, grep: [/other/] });
    expect(rerun.report.run.carried?.serialGroups.flatMap((group) => group.attempts.map((attempt) => attempt.members.map((member) => member.status)))).toEqual([['passed', 'skipped']]);
    for (const name of ['report.json', 'report-with-reruns.json']) {
      const text = readFileSync(path.join(created.dir, '.e2e', name), 'utf8');
      assertValidReport(JSON.parse(text));
      expect(text).not.toContain(`"${retired?.id}`);
    }
  });

  it('reruns a failed serial member the target grep keeps off with --last-failed, beside the member that brings it', async () => {
    const created = project({
      'tests/flow.e2e.ts': "import { existsSync } from 'node:fs';\nimport { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n  test('step a', async () => {});\n  test('step b', async () => { if (!existsSync(new URL('./fixed', import.meta.url))) throw new Error('not yet'); });\n});\n",
      'e2e.config.ts': configSource([fakeTarget('g', ', grep: /step a/')]),
    });
    expect((await runIt(created)).results.map((result) => [result.test.title, result.status])).toEqual([['step a', 'passed'], ['step b', 'failed']]);
    writeFileSync(path.join(created.dir, 'tests/fixed'), '');
    const rerun = await runIt(created, { lastFailed: true });
    expect(rerun.results.map((result) => [result.test.title, result.status])).toEqual([['step a', 'passed'], ['step b', 'passed']]);
    expect(rerun.report.run.carried?.results ?? []).toEqual([]);
  });

  it('cuts a serial group the target grep takes one member of alike on every shard, so the shards merge', () => {
    const created = project({
      'tests/flow.e2e.ts': "import { test } from 'e2e';\ntest.describe('flow', { serial: true }, () => {\n  test('step a', async () => {});\n  test('step b', async () => {});\n});\n",
      'tests/other.e2e.ts': test('step b other'),
      'e2e.config.ts': configSource([fakeTarget('g', ', grep: /step b/')]),
    });
    for (const shard of ['1', '2']) expect(cli(created.dir, ['run', '--shard', `${shard}/2`, '--output', `s${shard}`]).status).toBe(0);
    const merged = cli(created.dir, ['merge-reports', 's1', 's2', '--output', 'merged']);
    expect(merged.stderr).not.toContain('incompatible shard selection');
    expect(merged.status).toBe(0);
    const report = JSON.parse(readFileSync(path.join(created.dir, 'merged', 'report.json'), 'utf8')) as { run: { results: { titlePath: string[]; status: string }[] } };
    expect(report.run.results.map((result) => [result.titlePath.at(-1) ?? '', result.status]).toSorted((a, b) => a[0]!.localeCompare(b[0]!))).toEqual([
      ['step a', 'passed'],
      ['step b', 'passed'],
      ['step b other', 'passed'],
    ]);
  });

  it("carries no failure for a target the test's targets option now keeps it off", async () => {
    const created = project({ 'tests/a.e2e.ts': failsUntil('a', 'never'), 'e2e.config.ts': configSource([fakeTarget('api'), fakeTarget('ui')]) });
    expect((await runIt(created)).results.map((result) => [result.target.name, result.status])).toEqual([['api', 'failed'], ['ui', 'failed']]);
    writeFileSync(path.join(created.dir, 'tests/a.e2e.ts'), failsUntil('a', 'never').replace('test("a", ', "test(\"a\", { targets: ['api'] }, "));
    const rerun = await runIt(created, { lastFailed: true });
    expect(rerun.results.filter((result) => result.selected !== false).map((result) => [result.target.name, result.status])).toEqual([['api', 'failed']]);
    expect(rerun.report.run.carried?.results.map((result) => result.targetId) ?? []).toEqual([]);
  });

  it('drops a failed setup from --last-failed history once target grep removes every consumer', async () => {
    const created = project({
      'tests/setup/auth.e2e.ts': "import { test } from 'e2e';\ntest.setup('sign in', { sessions: ['member'] }, async () => { throw new Error('setup failed'); });\n",
      'tests/a.e2e.ts': "import { test } from 'e2e';\ntest('member view', { session: 'member' }, async () => {});\ntest('public view', async () => {});\n",
      'e2e.config.ts': configSource([fakeTarget('api')]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'e2e.config.ts'), configSource([fakeTarget('api', ', grep: /public view/')]));
    const rerun = await runIt(created, { lastFailed: true, passWithNoTests: true });
    expect(rerun.report.run.carried?.results ?? []).toEqual([]);
    const folded = JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')) as {
      run: { status: string; results: { titlePath: string[]; status: string }[] };
    };
    expect(folded.run.status).toBe('passed');
    expect(folded.run.results.some((result) => result.titlePath.at(-1) === 'sign in' && result.status === 'failed')).toBe(false);
  });

  it('keeps off-platform skipped rows in report-with-reruns.json on --last-failed', async () => {
    const created = project({
      'tests/a.e2e.ts': `${failsUntil('web test', 'fixed')}test('ios only', { platforms: ['ios'] }, async () => {});\n`,
      'e2e.config.ts': configSource([fakeTarget('web')]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'tests/fixed'), '');
    const rerun = await runIt(created, { lastFailed: true });
    expect(rerun.exitCode).toBe(0);
    const folded = JSON.parse(readFileSync(path.join(created.dir, '.e2e', 'report-with-reruns.json'), 'utf8')) as {
      run: { results: { titlePath: string[]; status: string; skip?: { cause: string } }[] };
    };
    expect(folded.run.results.find((result) => result.titlePath.at(-1) === 'ios only')).toMatchObject({
      status: 'skipped',
      skip: { cause: 'platform-unavailable' },
    });
  });

  it('keeps a failed setup carried when its consumer file fails to import during a narrowed --last-failed rerun', async () => {
    const created = project({
      'tests/setup/auth.e2e.ts': "import { test } from 'e2e';\ntest.setup('sign in', { sessions: ['member'] }, async () => { throw new Error('setup failed'); });\n",
      'tests/a.e2e.ts': test('member view', "{ session: 'member' }"),
      'tests/b.e2e.ts': test('other view'),
      'e2e.config.ts': configSource([fakeTarget('api')]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'tests/a.e2e.ts'), "import { test } from 'e2e';\nthrow new Error('now broken');\n");
    const rerun = await runIt(created, { lastFailed: true, passWithNoTests: true, files: ['tests/b.e2e.ts'] });
    expect(rerun.report.run.carried?.results.some((result) => result.titlePath.at(-1) === 'sign in')).toBe(true);
  });

  it('keeps a failure only on the targets that still find a file that no longer collects', async () => {
    const created = project({
      'tests/a.e2e.ts': failsUntil('a', 'never'),
      'tests/b.e2e.ts': test('b'),
      'e2e.config.ts': configSource([fakeTarget('api'), fakeTarget('ui')]),
    });
    expect((await runIt(created)).exitCode).toBe(1);
    writeFileSync(path.join(created.dir, 'e2e.config.ts'), configSource([fakeTarget('api', ", tests: ['tests/**/*.e2e.ts', '!tests/a.e2e.ts']"), fakeTarget('ui')]));
    writeFileSync(path.join(created.dir, 'tests/a.e2e.ts'), "import { test } from 'e2e';\nthrow new Error('now broken');\n");
    const rerun = await runIt(created, { lastFailed: true, passWithNoTests: true, files: ['tests/b.e2e.ts'] });
    expect(rerun.report.run.carried?.results.map((result) => [result.targetId, result.file])).toEqual([['ui', 'tests/a.e2e.ts']]);
  });

  it('lists all target globs and near misses when no glob finds a file', () => {
    const empty = project({
      'api/login.test.ts': "export {};\n",
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'api/**/*.e2e.ts'"), fakeTarget('web')]),
    });
    const listed = cli(empty.dir, ['list']);
    expect(listed.status).toBe(2);
    expect(listed.stderr).toContain('NO_TESTS: no test file matched "api/**/*.e2e.ts", "tests/**/*.e2e.ts"');
    expect(listed.stderr).toContain('found api/login.test.ts, which the pattern does not match');
  });

  it("points a near miss for a target's own tests at that target, not the config", () => {
    const literal = project({
      'api/other.e2e.js': test('other'),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'api/login.e2e.ts'")]),
    });
    const listed = cli(literal.dir, ['list']);
    expect(listed.status).toBe(2);
    expect(listed.stderr).toContain('found api/other.e2e.js, which the pattern does not match: set tests on target "api" to a glob that matches');
    const inherited = project({ 'tests/other.e2e.js': test('other'), 'e2e.config.ts': configSource([fakeTarget('api')]) });
    expect(cli(inherited.dir, ['list']).stderr).toContain('set tests in the config to a glob such as "tests/**/*.e2e.js"');
  });

  it("names a target's own ! entry for a positional no target finds", () => {
    const created = project({
      'tests/wip/draft.e2e.ts': test('draft'),
      'tests/api/users.e2e.ts': test('api users'),
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: ['tests/**/*.e2e.ts', '!tests/wip/**']")]),
    });
    const listed = cli(created.dir, ['list', 'tests/wip/draft.e2e.ts']);
    expect(listed.status).toBe(2);
    expect(listed.stderr).toContain('NO_TESTS: no test file matched tests/wip/draft.e2e.ts (excluded by the tests entry "!tests/wip/**")');
  });

  it('lists through the built CLI, a target matching no file left with no pairs', () => {
    const created = project({
      ...FILES,
      'e2e.config.ts': configSource([fakeTarget('api', ", tests: 'tests/api/**/*.e2e.ts'"), fakeTarget('empty', ", tests: 'nowhere/**/*.e2e.ts'")]),
    });
    const listed = cli(created.dir, ['list', '--reporter', 'json']);
    expect(listed.stderr).toBe('');
    expect(listed.status).toBe(0);
    const output = JSON.parse(listed.stdout) as { pairs: { target: string; title: string }[] };
    expect(output.pairs.map((pair) => [pair.target, pair.title])).toEqual([['api', 'api users']]);
  });

  it('counts tests outside the selected target globs in NO_TESTS', () => {
    const created = project({
      ...FILES,
      'e2e.config.ts': configSource([...SPLIT.slice(0, 2), fakeTarget('empty', ", tests: 'nowhere/**/*.e2e.ts'")]),
    });
    const empty = cli(created.dir, ['list', '--target', 'empty']);
    expect(empty.status).toBe(2);
    expect(empty.stderr).toContain('in files outside the tests globs of target "empty"');
    const elsewhere = cli(created.dir, ['list', '--target', 'ui', 'tests/api/users.e2e.ts']);
    expect(elsewhere.status).toBe(2);
    expect(elsewhere.stderr).toContain('in files outside the tests globs of target "ui"');
  });
});
