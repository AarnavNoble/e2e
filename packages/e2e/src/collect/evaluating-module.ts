import path from 'node:path';
import { fileURLToPath } from 'node:url';
import util from 'node:util';

const FRAME = /^at (?:async )?(?:[^(]*? \()?(.+?):\d+(?::\d+)?\)?$/;
export const MODULE_LOADER = 'node:internal/modules/esm/';
export const DIRECT_FRAMES = 200;

export function evaluatingModule(): string | undefined {
  const direct = runningModule();
  if (direct.loader) return moduleFile(direct.location);
  return evaluatingModuleFromStack();
}

export function evaluatingModuleFromStack(): string | undefined {
  return moduleFile(outermostBeforeLoader(stackLocations()).location);
}

export function calledFrom(matches: (location: string) => boolean): boolean {
  return directLocations().some(matches) || stackLocations().some(matches);
}

function stackLocations(): string[] {
  const mapped = process.sourceMapsEnabled;
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = Infinity;
  let stack: string;
  try {
    if (mapped) process.setSourceMapsEnabled(false);
    stack = new Error().stack ?? '';
  } finally {
    if (mapped) process.setSourceMapsEnabled(true);
    Error.stackTraceLimit = limit;
  }
  return stack.split('\n').slice(1).flatMap((line) => FRAME.exec(line.trim())?.[1] ?? []);
}

export function runningModule(): { readonly location: string | undefined; readonly loader: boolean } {
  return outermostBeforeLoader(directLocations());
}

function directLocations(): string[] {
  return util.getCallSites(DIRECT_FRAMES, { sourceMap: false }).map((site) => site.scriptName);
}

function outermostBeforeLoader(locations: readonly string[]): { readonly location: string | undefined; readonly loader: boolean } {
  let outermost: string | undefined;
  for (const location of locations) {
    if (location.startsWith(MODULE_LOADER)) return { location: outermost, loader: true };
    if (location.startsWith('file:') || path.isAbsolute(location)) outermost = location;
  }
  return { location: outermost, loader: false };
}

function moduleFile(location: string | undefined): string | undefined {
  return location?.startsWith('file:') === true ? fileURLToPath(location) : location;
}
