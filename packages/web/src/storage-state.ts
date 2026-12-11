/**
 * The engine's `storage` group: a handle's cookies and origin storage as
 * Playwright's storage state, in a versioned JSON envelope. A set replaces
 * the handle's context with one seeded from it.
 */

import { EngineError, type EngineStorage } from '@e2e-dev/core/engine';
import type { StorageState } from './attempt-session.ts';
import type { PlaywrightSurface } from './surface.ts';

const STATE_FORMAT = 'playwright-storage-state';

export function storageOf(surface: PlaywrightSurface): EngineStorage {
  return {
    get: (call) => surface.guard(call, 'storage read', async () => {
      const state = await surface.requireContext().storageState({ indexedDB: true });
      return { data: new Blob([JSON.stringify({ format: STATE_FORMAT, version: 1, state })], { type: 'application/json' }) };
    }),
    set: (storage, call) => surface.guard(call, 'storage write', async (currentOperation) => {
      const state = storageStateOf(await storage.data.text());
      await surface.requireSession().replace(state, currentOperation);
    }),
  };
}

/** The storage state inside a `storage.get` envelope; anything else is `INVALID_STATE`. */
function storageStateOf(data: string): StorageState {
  let envelope: unknown;
  try {
    envelope = JSON.parse(data);
  } catch {
    throw new EngineError('INVALID_STATE', 'the stored browser storage is not JSON', { retryable: false });
  }
  const { format, version, state } = (typeof envelope === 'object' && envelope !== null ? envelope : {}) as { format?: unknown; version?: unknown; state?: unknown };
  if (format !== STATE_FORMAT || version !== 1) {
    throw new EngineError('INVALID_STATE', `unsupported storage format ${String(format)}@${String(version)}`, { retryable: false });
  }
  // A string here would be read by Playwright as a file path; stored storage must never point the browser at the filesystem.
  if (!isStorageState(state)) throw new EngineError('INVALID_STATE', 'the stored storage is not a storage-state object', { retryable: false });
  return state;
}

/** True for the storage-state object shape; a string (a file path) or anything else is refused. */
function isStorageState(data: unknown): data is StorageState {
  return (
    typeof data === 'object' &&
    data !== null &&
    Array.isArray((data as { cookies?: unknown }).cookies) &&
    Array.isArray((data as { origins?: unknown }).origins)
  );
}
