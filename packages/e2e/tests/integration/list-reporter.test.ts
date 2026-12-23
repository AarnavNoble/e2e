import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { defineEngine } from '@e2e-dev/core/lib/engine/index';
import { createFakeEngine, startWith } from '../helpers/fake-engine.ts';
import { engineConfig } from '../helpers/fixture-config.ts';
import { runProject, type FixtureProject } from '../helpers/run-project.ts';
import { snapshot } from '../helpers/snapshot.ts';

describe('list reporter output', () => {
  it('tallies a --repeat-each run: the tests that passed every run, and the flaky runs of the one that did not with the code each retry recovered from', async () => {
    const written: string[] = [];
    const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    });
    let project: FixtureProject | undefined;
    try {
      const run = await runProject(
        { 'tests/repeat.e2e.ts': `import { readFileSync, writeFileSync } from 'node:fs';
          import { test, expect } from 'e2e';
          test('always passes', async () => {});
          test('fails every other <b>attempt</b>', async () => {
            const file = new URL('../count.txt', import.meta.url);
            let count = 0;
            try { count = Number(readFileSync(file, 'utf8')); } catch {}
            writeFileSync(file, String(count + 1));
            expect(count % 2).toBe(0);
          });` },
        {
          appUrl: 'http://127.0.0.1:4599',
          config: {
            targets: [{ name: 'fake', engine: defineEngine({ name: 'fake', version: '1', appIdentity: () => 'fake', start: startWith({ observe: async () => snapshot([]) }), platform: 'custom'}) }],
            cache: 'off',
            workers: 1,
            retries: 1,
          },
          runOptions: { quiet: false, repeatEach: 3, reporters: ['list', 'markdown'] },
        },
      );
      project = run.project;
      stdoutWrite.mockRestore();
      const output = stripVTControlCharacters(written.join(''));
      expect(output).toMatch(/Repeats {2}1 of 2 tests passed all 3 runs\n/u);
      const line = '1/3 passed · repeat 1 flaky (ASSERTION_FAILED) · repeat 2 flaky (ASSERTION_FAILED)';
      expect(output).toMatch(new RegExp(`× [| ]fake[| ] tests/repeat\\.e2e\\.ts > fails every other <b>attempt</b> {2}${line.replaceAll('(', '\\(').replaceAll(')', '\\)')}\n`, 'u'));
      const summary = readFileSync(path.join(project.dir, '.e2e', 'summary.md'), 'utf8');
      expect(summary).toContain('**Repeats:** 1 of 2 tests passed all 3 runs');
      expect(summary).toContain(`\`tests/repeat.e2e.ts\` fails every other &lt;b&gt;attempt&lt;/b&gt;: ${line}`);
    } finally {
      stdoutWrite.mockRestore();
      project?.cleanup();
    }
  });

  it('reports aggregate connection failures in list output, JSON, JUnit and hook skip reasons', async () => {
    const written: string[] = [];
    const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    });
    const failure = `new AggregateError([
      new Error('connect ECONNREFUSED ::1:3000'),
      new Error('connect ECONNREFUSED 127.0.0.1:3000'),
    ], '')`;
    const reason = 'connect ECONNREFUSED ::1:3000; connect ECONNREFUSED 127.0.0.1:3000';
    let project: FixtureProject | undefined;
    try {
      const run = await runProject(
        {
          'tests/connection.e2e.ts': `import { test } from 'e2e';
            test('connection refused', () => { throw ${failure}; });`,
          'tests/hook.e2e.ts': `import { test } from 'e2e';
            test.beforeAll(() => { throw ${failure}; });
            test('never runs', () => { throw new Error('body must not run'); });`,
        },
        {
          config: engineConfig(createFakeEngine().engine),
          runOptions: { quiet: false, reporters: ['list', 'junit'] },
        },
      );
      project = run.project;
      stdoutWrite.mockRestore();
      const output = stripVTControlCharacters(written.join(''));
      expect(run.outcome.exitCode).toBe(1);
      expect(output).toContain(`ERROR: ${reason}`);
      expect(output).toContain(`beforeAll failed: ${reason}`);
      const failed = run.outcome.report.run.results.find((result) => result.status === 'failed');
      expect(failed?.attempts[0]?.error).toMatchObject({ code: 'ERROR', message: reason });
      const skipped = run.outcome.report.run.results.find((result) => result.status === 'skipped');
      expect(skipped?.skip).toMatchObject({ cause: 'hook-failed', reason: `beforeAll failed: ${reason}` });
      expect(run.outcome.report.run.errors).toContainEqual(expect.objectContaining({ code: 'HOOK_FAILED', message: `beforeAll failed: ${reason}` }));
      const xml = readFileSync(path.join(project.dir, '.e2e', 'junit.xml'), 'utf8');
      expect(xml).toContain(`<failure message="${reason}" type="ERROR">`);
      expect(xml).toContain(`<skipped message="beforeAll failed: ${reason}"`);
    } finally {
      stdoutWrite.mockRestore();
      project?.cleanup();
    }
  });

  it('shows a cleanup failure under a passed test and in the summary, not a green summary with exit 3', async () => {
    const written: string[] = [];
    const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    });
    let project: FixtureProject | undefined;
    try {
      const fake = createFakeEngine({
        onClose() {
          throw new Error('close exploded');
        },
      });
      const run = await runProject(
        {
          'tests/close-fail.e2e.ts': `import { test } from 'e2e';\n\ntest('taps a node', async ({ screen }) => {\n  await screen.navigate('/');\n  await screen.getByRole('button', { name: 'Submit' }).tap();\n});\n`,
        },
        {
          appUrl: 'http://127.0.0.1:4599',
          config: engineConfig(fake.engine),
          runOptions: { quiet: false, reporters: ['list'] },
        },
      );
      project = run.project;
      stdoutWrite.mockRestore();
      const output = stripVTControlCharacters(written.join(''));
      expect(run.outcome.exitCode).toBe(3);
      expect(output).toMatch(/✓ .+ tests\/close-fail\.e2e\.ts > taps a node/);
      expect(output).toMatch(/cleanup failed: ENGINE_FAILURE: disposing the handle failed: close exploded/);
      expect(output).toMatch(/Cleanup +1 cleanup failure: ENGINE_FAILURE: disposing the handle failed: close exploded/);
    } finally {
      stdoutWrite.mockRestore();
      project?.cleanup();
    }
  });
});
