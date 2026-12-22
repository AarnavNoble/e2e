import { describe, expect, it, vi } from 'vitest';
import { launch } from '@e2e-dev/core';
import { ConfigurationError, defineEngine, type EngineSessionHandle } from '@e2e-dev/core/engine';
import { openInitialApp } from '@e2e-dev/core/lib/run/app';

function engineOf(handle: Partial<EngineSessionHandle>) {
  return defineEngine({
    name: 'probe',
    version: '1.0.0',
    platform: 'kiosk',
    appIdentity: () => 'probe',
    start: async () => ({
      launch: async () => ({
        observe: async () => ({ revision: '1', root: { ref: { id: 'root', revision: '1' }, role: 'root' }, viewport: { width: 800, height: 600 } }),
        locate: async () => [],
        perform: async () => undefined,
        actions: { kinds: ['tap'] as const },
        artifacts: { screenshot: async () => new Blob([new Uint8Array()], { type: 'image/png' }) },
        dispose: async () => undefined,
        ...handle,
      }),
      dispose: async () => undefined,
    }),
  });
}

describe('openInitialApp', () => {
  it('calls openApp for an engine with openApp and a base URL (even when navigate also exists)', async () => {
    const openApp = vi.fn(async () => undefined);
    const navigate = vi.fn(async () => undefined);
    await using context = await launch(engineOf({ openApp, navigate, baseUrl: 'https://app.example.com' }));
    expect(await openInitialApp(context.app)).toBe(true);
    expect(openApp).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('launches a pinned app when openApp succeeds without a base URL', async () => {
    const openApp = vi.fn(async () => undefined);
    await using context = await launch(engineOf({ openApp, navigate: async () => undefined }));
    expect(await openInitialApp(context.app)).toBe(true);
    expect(openApp).toHaveBeenCalledTimes(1);
  });

  it.each(['APP_URL_REQUIRED', 'UNSUPPORTED_CAPABILITY'])('fails with the %s an engine throws when it opens the app', async (code) => {
    const openApp = async () => {
      throw new ConfigurationError(code, 'cannot open');
    };
    await using context = await launch(engineOf({ openApp }));
    await expect(openInitialApp(context.app)).rejects.toMatchObject({ code });
  });

  it('preserves URL-free APP_URL_REQUIRED diagnostics for query-bearing relative paths and drops unsafe APP_UNREACHABLE detail', async () => {
    const { EngineError } = await import('@e2e-dev/core/engine');
    await using noBase = await launch(
      engineOf({
        navigate: async () => {
          throw new ConfigurationError('APP_URL_REQUIRED', 'screen.navigate() needs app.linkBase to join a path to; the target declares none');
        },
      }),
    );
    await expect(noBase.screen.navigate('/orders?token=secret')).rejects.toMatchObject({
      code: 'APP_URL_REQUIRED',
      message: expect.stringContaining('app.linkBase'),
    });

    await using unreachable = await launch(
      engineOf({
        navigate: async () => {
          throw new EngineError('APP_UNREACHABLE', 'failed at /login?token=secret123', { retryable: false });
        },
        baseUrl: 'http://127.0.0.1:4599',
      }),
    );
    const error = await unreachable.screen.navigate('/login').then(() => undefined, (cause: unknown) => cause as Error);
    expect(error).toMatchObject({ code: 'APP_UNREACHABLE' });
    expect(error?.message).not.toContain('secret123');
    expect(String(error?.cause)).not.toContain('secret123');
  });

  it('returns false when neither openApp nor a base URL is present', async () => {
    await using context = await launch(engineOf({ navigate: async () => undefined }));
    expect(await openInitialApp(context.app)).toBe(false);
  });
});
