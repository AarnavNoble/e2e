import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './public-packages.ts';

function pinsIn(file: string): [string, string][] {
  const text = readFileSync(join(REPO_ROOT, file), 'utf8');
  return [...text.matchAll(/uses: ([\w.-]+\/[\w.-]+)@(\S+ # \S+)/gu)].map(([, action, ref]) => [action!, `${action!}@${ref!}`]);
}

void test('the pinned actions match in the docs, the e2e skill, and the CI templates, so a user copying any gets what init writes', () => {
  const pins = new Map(globSync('packages/e2e/templates/ci/*', { cwd: REPO_ROOT }).flatMap(pinsIn));
  for (const action of ['actions/checkout', 'actions/setup-node', 'pnpm/action-setup', 'oven-sh/setup-bun']) assert.ok(pins.has(action), action);

  const pages = globSync(['docs/**/*.{md,mdx}', 'skills/e2e/**/*.{md,mdx}'], { cwd: REPO_ROOT, exclude: ['**/node_modules'] });
  const mismatches = pages.flatMap((file) =>
    pinsIn(file)
      .filter(([action, pin]) => pins.has(action) && pins.get(action) !== pin)
      .map(([, pin]) => `${file}: ${pin}`));
  assert.deepEqual(mismatches, []);
});
