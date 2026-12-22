
import { statSync } from 'node:fs';
import path from 'node:path';
import { ConfigurationError } from '@e2e-dev/core/lib/internal/errors';
import { compileGlob, compileGlobList, literalPrefix } from '@e2e-dev/core/lib/internal/globs';
import { describeValue } from '@e2e-dev/core/lib/config/validate';

const DEFAULT_TESTS_GLOB = 'tests/**/*.e2e.ts';

export function normalizeTests(tests: unknown, projectRoot: string, label = 'tests'): readonly string[] {
  const patterns = tests === undefined ? [DEFAULT_TESTS_GLOB] : tests;
  const list = typeof patterns === 'string' ? [patterns] : patterns;
  if (!Array.isArray(list)) {
    throw new ConfigurationError(
      'INVALID_CONFIG',
      `${label} must be a glob or a list of globs relative to the project root, got ${describeValue(list)}`,
    );
  }
  if (list.length === 0) {
    throw new ConfigurationError('INVALID_CONFIG', `${label} must not be empty`);
  }
  const globs: string[] = [];
  for (const glob of list) {
    if (typeof glob !== 'string' || glob === '') {
      throw new ConfigurationError(
        'INVALID_CONFIG',
        `${label} must be a glob or a list of globs relative to the project root, got ${describeValue(glob)} in the list`,
      );
    }
    globs.push(glob);
  }
  let compiled: ReturnType<typeof compileGlobList>;
  try {
    compiled = compileGlobList(globs);
  } catch (cause) {
    if (label === 'tests' || !(cause instanceof ConfigurationError)) throw cause;
    throw new ConfigurationError(cause.code, `${label}: ${cause.message}`);
  }
  if (compiled.include.length === 0) {
    throw new ConfigurationError(
      'INVALID_CONFIG',
      `${label} has only "!" exclusions, which select nothing; add a glob that selects files, such as ["tests/**/*.e2e.ts", ${globs.map((glob) => JSON.stringify(glob)).join(', ')}]`,
    );
  }
  for (const entry of globs) rejectDirectoryEntry(entry, projectRoot, label);
  return [...new Set(globs)];
}

export function titlePatterns(value: unknown, label: string): readonly RegExp[] | undefined {
  if (value === undefined) return undefined;
  const list: readonly unknown[] = Array.isArray(value) ? (value as readonly unknown[]) : [value];
  if (list.length === 0) {
    throw new ConfigurationError('INVALID_CONFIG', `${label} must be a RegExp or a non-empty list of RegExps, got an empty list`);
  }
  const badIndex = list.findIndex((pattern) => !(pattern instanceof RegExp));
  if (badIndex !== -1) {
    const got = Array.isArray(value) ? `${describeValue(list[badIndex])} in the list` : describeValue(value);
    throw new ConfigurationError('INVALID_CONFIG', `${label} must be a RegExp or a non-empty list of RegExps, got ${got}`);
  }
  return [...(list as readonly RegExp[])];
}

function rejectDirectoryEntry(entry: string, projectRoot: string, label: string): void {
  const excluding = entry.startsWith('!');
  const glob = compileGlob(excluding ? entry.slice(1) : entry);
  const names = literalPrefix(glob);
  if (names.length !== glob.segments.length) return;
  if (statSync(path.join(projectRoot, ...names), { throwIfNoEntry: false })?.isDirectory() !== true) return;
  const dir = names.join('/');
  throw new ConfigurationError(
    'INVALID_GLOB',
    excluding
      ? `${label} entry ${JSON.stringify(entry)} names a directory, and a glob names files, so it excludes nothing; write "!${dir}/**" to exclude everything under it`
      : `${label} entry ${JSON.stringify(entry)} names a directory, and a glob names files, so it selects nothing; write "${dir}/**/*.e2e.ts" to select the test files under it`,
  );
}
