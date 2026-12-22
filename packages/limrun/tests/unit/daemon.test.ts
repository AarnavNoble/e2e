import { beforeEach, expect, it, vi } from 'vitest';
import { assertDriverVersion, attach } from '../../src/daemon.ts';

const mocks = vi.hoisted(() => ({ manifest: {} as unknown, allocate: vi.fn(), install: vi.fn(), client: vi.fn() }));
vi.mock('agent-device', () => ({ createAgentDeviceClient: mocks.client, stopDaemon: vi.fn() }));
vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  readFileSync: () => JSON.stringify(mocks.manifest),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.manifest = { name: 'agent-device', version: '0.21.28' };
  mocks.client.mockReturnValue({ leases: { allocate: mocks.allocate }, apps: { install: mocks.install } });
});

const daemon = { stateDir: '/daemon', daemon: { pid: 1 }, started: true };
const host = { env: {}, cwd: '/project' };
const request = { runId: 'run', slot: 0, platform: 'ios' as const, app: 'com.example.app', appPath: '/build' };

it.each(['ios', 'android'] as const)('uses the requested %s app when installation returns no identifier and keeps the session private', async (platform) => {
  const leaseBackend = `${platform}-instance`;
  mocks.allocate.mockResolvedValueOnce({ retainOnClose: true, tenantId: 'e2e', runId: 'run', leaseId: 'lease', backend: leaseBackend });
  mocks.install.mockResolvedValueOnce({});
  const binding = await attach(daemon, host, { ...request, platform }, new AbortController().signal);
  expect(binding.installedApp).toBe(request.app);
  expect(binding.client).toStrictEqual({ stateDir: '/daemon', tenant: 'e2e', runId: 'run', leaseId: 'lease', leaseBackend, leaseProvider: 'limrun' });
  expect(mocks.install).toHaveBeenCalledWith(expect.objectContaining({
    appPath: request.appPath,
    app: request.app,
    platform,
    ...(platform === 'ios' ? { udid: 'limrun:ios:lease' } : { serial: 'limrun:android:lease' }),
  }));
  const session = expect.stringMatching(/^e2e-lease-[0-9a-f]{8}$/);
  expect(mocks.client.mock.calls).toEqual([
    [{ stateDir: '/daemon', session }, { host }],
    [{ ...binding.client, session }, { host }],
  ]);
});

it('cancels an in-flight allocation before installation', async () => {
  const controller = new AbortController();
  mocks.allocate.mockImplementationOnce(({ signal }: { signal: AbortSignal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    controller.abort(new Error('allocation cancelled'));
  }));
  await expect(attach(daemon, host, request, controller.signal)).rejects.toThrow('allocation cancelled');
  expect(mocks.install).not.toHaveBeenCalled();
});

it('reads the version of the installed agent-device', () => {
  expect(() => assertDriverVersion('0.21.28')).not.toThrow();
  expect(() => assertDriverVersion('0.21.27')).toThrow('@e2e-dev/limrun uses agent-device 0.21.28, but @e2e-dev/mobile uses 0.21.27. Install matching versions.');
});

it('names an agent-device manifest missing its version', () => {
  mocks.manifest = { name: 'agent-device' };
  expect(() => assertDriverVersion('0.21.28')).toThrow(/^Cannot find the installed agent-device version: .*package\.json declares none$/);
});
