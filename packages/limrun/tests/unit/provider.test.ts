import { existsSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from 'agent-device';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { limrun } from '../../src/provider.ts';
import type { DeviceRequest } from '@e2e-dev/mobile';

const mocks = vi.hoisted(() => {
  const endpoints = () => ({ create: vi.fn(), get: vi.fn(), delete: vi.fn<(id: string, options: { signal: AbortSignal }) => Promise<void>>(async () => {}) });
  return {
    plugin: vi.fn(), home: vi.fn(async (_home: string) => {}),
    heartbeat: vi.fn(), stopHeartbeat: vi.fn(async () => {}), ios: endpoints(), android: endpoints(), options: vi.fn(), attach: vi.fn(), version: vi.fn(), androidTools: vi.fn(async () => {}),
    ensure: vi.fn(async ({ stateDir }: { stateDir: string; host: { env: NodeJS.ProcessEnv; cwd: string } }) => ({ stateDir, daemon: { pid: 1 }, started: true })),
    stop: vi.fn(async (_daemon: unknown, _options: { signal: AbortSignal }) => ({ stopped: true, mode: 'graceful' })),
    NotFoundError: class NotFoundError extends Error {},
  };
});
vi.mock('@limrun/api', () => ({ default: class {
  static NotFoundError = mocks.NotFoundError;
  iosInstances = mocks.ios;
  androidInstances = mocks.android;
  constructor(options: unknown) { mocks.options(options); }
} }));
vi.mock('@e2e-dev/mobile/lease', () => ({ agentDevicePlugin: () => ({ assertVersion: mocks.plugin, prepareHome: mocks.home }) }));
vi.mock('../../src/heartbeat.ts', () => ({ startHeartbeat: mocks.heartbeat }));
vi.mock('agent-device', async (original) => ({ ...(await original<typeof import('agent-device')>()), ensureDaemon: mocks.ensure, stopDaemon: mocks.stop }));
vi.mock('../../src/daemon.ts', async (original) => ({ ...(await original<typeof import('../../src/daemon.ts')>()), assertAndroidTools: mocks.androidTools, assertDriverVersion: mocks.version, attach: mocks.attach }));

const instance = (id = 'ios-test') => ({ metadata: { id }, status: { state: 'ready', apiUrl: 'https://device.example', token: 'instance-secret', adbWebSocketUrl: 'wss://adb.example' } });
const request = (overrides: Partial<DeviceRequest> = {}): DeviceRequest => ({
  platform: 'ios', runId: 'run-a', targetName: 'ios', slot: 0, slots: 1, agentDeviceVersion: '0.21.22',
  projectRoot: '/project', env: { LIMRUN_API_KEY: 'run-key', PATH: '/bin' }, signal: new AbortController().signal, log: vi.fn(), ...overrides,
});
const cleanup = (env = request().env) => ({ runId: 'run-a', targetName: 'ios', env, signal: new AbortController().signal, log: vi.fn() });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.heartbeat.mockResolvedValue(mocks.stopHeartbeat);
  mocks.ios.create.mockResolvedValue(instance());
  mocks.ios.get.mockResolvedValue(instance());
  mocks.android.create.mockResolvedValue(instance('android-test'));
  mocks.android.get.mockResolvedValue(instance('android-test'));
  mocks.attach.mockResolvedValue({ client: { stateDir: '/state', leaseId: 'driver-lease' }, deviceId: 'limrun:ios:driver-lease' });
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const [{ stateDir }] of mocks.ensure.mock.calls) rmSync(path.dirname(stateDir), { recursive: true, force: true });
});

const daemonDir = () => path.dirname(mocks.ensure.mock.calls[0]![0].stateDir);
const registered = { pid: 42, processStartTime: 'start' };
async function register(stateDir: string): Promise<void> {
  await mkdir(stateDir, { recursive: true });
  await writeFile(path.join(stateDir, 'daemon.json'), JSON.stringify({ ...registered, token: 'private' }));
}

it('requires the run key and matching driver before creating a device', async () => {
  await expect(limrun().acquire(request({ env: {} }))).rejects.toThrow(/LIMRUN_API_KEY/);
  expect(mocks.ios.create).not.toHaveBeenCalled();
  expect(mocks.version).toHaveBeenCalledWith('0.21.22');
  expect(mocks.plugin).toHaveBeenCalledWith('0.21.22');
});

it("checks the Limrun plugin against the engine's agent-device before creating a device", async () => {
  mocks.plugin.mockImplementationOnce(() => { throw new Error('@agent-device/limrun 0.21.21 is installed, but @e2e-dev/mobile runs agent-device 0.21.22. Install matching versions.'); });
  await expect(limrun().acquire(request())).rejects.toThrow(/Install matching versions/);
  expect(mocks.ios.create).not.toHaveBeenCalled();
});

it.each([undefined, 'https://run.example'])('selects the API endpoint from the run environment: %s', async (baseURL) => {
  const provider = limrun();
  const lease = await provider.acquire(request({ env: { LIMRUN_API_KEY: 'run-key', LIMRUN_BASE_URL: baseURL } }));
  expect(mocks.options).toHaveBeenCalledWith(expect.objectContaining({
    apiKey: 'run-key', baseURL: baseURL ?? 'https://api.limrun.com',
  }));
  await provider.release(lease, cleanup());
});

it('isolates concurrent slots and targets, uses run credentials, and never mutates process.env', async () => {
  const before = { ...process.env };
  const provider = limrun({ region: 'eu', hardTimeout: '30m', ios: { model: 'ipad' }, android: { osVersion: '16' } });
  const env = { LIMRUN_API_KEY: 'run-key', LIM_IOS_INSTANCE_URL: 'foreign', LIM_IOS_INSTANCE_TOKEN: 'foreign-token', AGENT_DEVICE_STATE_DIR: 'foreign-dir', AGENT_DEVICE_DAEMON_POLICY: '/policy.json' };
  const [ios, android] = await Promise.all([provider.acquire(request({ env })), provider.acquire(request({ platform: 'android', targetName: 'android', slot: 1, env }))]);
  try {
    expect(mocks.options).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'run-key', maxRetries: 0 }));
    expect(mocks.ios.create).toHaveBeenCalledWith(expect.objectContaining({ spec: { region: 'eu', hardTimeout: '30m', model: 'ipad' } }));
    expect(mocks.android.create).toHaveBeenCalledWith(expect.objectContaining({ spec: { region: 'eu', hardTimeout: '30m', clues: [{ kind: 'OSVersion', osVersion: '16' }] } }));
    const started = mocks.ensure.mock.calls.map(([options]) => options);
    const iosDaemon = started.find(({ host }) => host.env['LIM_IOS_INSTANCE_URL'] !== undefined)!;
    const androidDaemon = started.find(({ host }) => host.env['LIM_ANDROID_INSTANCE_URL'] !== undefined)!;
    expect(iosDaemon.stateDir).not.toBe(androidDaemon.stateDir);
    expect(iosDaemon.host.env).toMatchObject({ LIMRUN_API_KEY: 'run-key', LIM_IOS_INSTANCE_URL: 'https://device.example', LIM_IOS_INSTANCE_TOKEN: 'instance-secret' });
    expect(androidDaemon.host.env.LIM_IOS_INSTANCE_URL).toBeUndefined();
    expect(iosDaemon.host.env.AGENT_DEVICE_STATE_DIR).toBeUndefined();
    expect(iosDaemon.host.env.AGENT_DEVICE_HOME).not.toBe(androidDaemon.host.env.AGENT_DEVICE_HOME);
    const compareHomes = (a: string | undefined, b: string | undefined) => (a ?? '').localeCompare(b ?? '');
    expect(mocks.home.mock.calls.map(([home]) => home).toSorted(compareHomes)).toEqual(
      [iosDaemon.host.env.AGENT_DEVICE_HOME, androidDaemon.host.env.AGENT_DEVICE_HOME].toSorted(compareHomes),
    );
    expect(iosDaemon.host.env.AGENT_DEVICE_DAEMON_POLICY).toBe('/policy.json');
    for (const { stateDir, host } of started) {
      expect(mocks.attach).toHaveBeenCalledWith(expect.objectContaining({ stateDir }), host, expect.anything(), expect.any(AbortSignal));
      expect(mocks.heartbeat).toHaveBeenCalledWith(expect.anything(), host, expect.any(Function));
    }
    expect(process.env).toEqual(before);
  } finally {
    await provider.release(ios, cleanup());
    await provider.release(android, cleanup());
  }
  expect(mocks.ios.delete).toHaveBeenCalledWith('ios-test', expect.anything());
  expect(mocks.stopHeartbeat).toHaveBeenCalledTimes(2);
  expect(mocks.android.delete).toHaveBeenCalledWith('android-test', expect.anything());
  for (const [{ stateDir, host }] of mocks.ensure.mock.calls) {
    expect(mocks.stop).toHaveBeenCalledWith(expect.objectContaining({ stateDir }), { clean: true, host, signal: expect.any(AbortSignal) });
    expect(existsSync(path.dirname(stateDir))).toBe(false);
  }
});

it("installs through the lease's daemon and reports only the installed identity", async () => {
  mocks.attach.mockResolvedValueOnce({ client: { stateDir: '/state' }, deviceId: 'device', installedApp: 'dev.example' });
  const provider = limrun();
  const lease = await provider.acquire(request({ appPath: '/project/build/App.app', app: 'dev.example' }));
  expect(lease.installedApp).toBe('dev.example');
  expect(mocks.attach.mock.calls[0]![2]).toMatchObject({ appPath: '/project/build/App.app', app: 'dev.example' });
  await provider.release(lease, cleanup());
});

it('cleans a device when allocation or install fails, using a fresh cleanup signal', async () => {
  const controller = new AbortController();
  mocks.attach.mockImplementationOnce(async () => { controller.abort(); throw new Error('install failed'); });
  await expect(limrun().acquire(request({ signal: controller.signal }))).rejects.toThrow(/install failed/);
  expect(mocks.stop.mock.calls[0]![1].signal.aborted).toBe(false);
  expect(mocks.ios.delete).toHaveBeenCalledWith('ios-test', { signal: expect.any(AbortSignal) });
  expect(mocks.ios.delete.mock.calls[0]![1].signal.aborted).toBe(false);
});

it('rejects with the abort reason when cancellation interrupts the allocation', async () => {
  const controller = new AbortController();
  const reason = new Error('another slot failed');
  mocks.attach.mockImplementationOnce(async () => {
    controller.abort(reason);
    throw new AppError('COMMAND_FAILED', 'request canceled', { reason: 'request_canceled' });
  });
  await expect(limrun().acquire(request({ signal: controller.signal }))).rejects.toBe(reason);
});

it.each(['connects', 'fails'] as const)('cancelled during daemon startup, deletes the instance at once and stops the daemon before rejecting when startup %s', async (outcome) => {
  const controller = new AbortController();
  const reason = new Error('interrupted');
  let finishStartup!: () => void;
  mocks.ensure.mockImplementationOnce(async ({ stateDir }) => {
    await register(stateDir);
    await new Promise<void>((resolve) => { finishStartup = resolve; });
    if (outcome === 'fails') throw new Error('readiness failed');
    return { stateDir, daemon: registered, started: true };
  });
  const acquisition = limrun().acquire(request({ signal: controller.signal }));
  const rejection = expect(acquisition).rejects.toBe(reason);
  await vi.waitFor(() => expect(finishStartup).toBeTypeOf('function'));
  controller.abort(reason);
  await vi.waitFor(() => expect(mocks.ios.delete).toHaveBeenCalledWith('ios-test', { signal: expect.any(AbortSignal) }));
  expect(mocks.stop).not.toHaveBeenCalled();
  expect(existsSync(daemonDir())).toBe(true);

  finishStartup();
  await rejection;
  expect(existsSync(daemonDir())).toBe(false);
  expect(mocks.stop).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ daemon: registered }), expect.objectContaining({ clean: true, signal: expect.objectContaining({ aborted: false }) }));
  expect(mocks.attach).not.toHaveBeenCalled();
});

it('gives up on a hung daemon startup when the cleanup budget ends, reports the state it kept, and stops a late daemon', async () => {
  const budget = new AbortController();
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => ms === 30_000 ? budget.signal : timeout(ms));
  const controller = new AbortController();
  let finishStartup!: (daemon: { stateDir: string; daemon: typeof registered; started: true }) => void;
  mocks.ensure.mockImplementationOnce(() => new Promise((resolve) => {
    finishStartup = resolve;
  }));
  const failure = limrun().acquire(request({ signal: controller.signal })).catch((error: unknown) => error);
  await vi.waitFor(() => expect(finishStartup).toBeTypeOf('function'));
  const stateDir = path.join(daemonDir(), 'state');
  controller.abort(new Error('interrupted'));
  await vi.waitFor(() => expect(mocks.ios.delete).toHaveBeenCalled());
  budget.abort(new DOMException('The operation timed out', 'TimeoutError'));
  const { message } = await failure as Error;
  expect(message).toContain('interrupted');
  expect(message).toContain('waiting for the Limrun daemon to start timed out');
  expect(message).toContain(`Retained state at ${stateDir}`);
  expect(existsSync(daemonDir())).toBe(true);
  finishStartup({ stateDir, daemon: registered, started: true });
  await vi.waitFor(() => expect(mocks.stop).toHaveBeenCalledWith(expect.objectContaining({ stateDir, daemon: registered }), expect.objectContaining({ clean: true })));
});

it('removes the directory without stopping anything when the daemon never registered', async () => {
  mocks.ensure.mockRejectedValueOnce(new Error('daemon did not start'));
  await expect(limrun().acquire(request())).rejects.toThrow(/^daemon did not start$/);
  expect(existsSync(daemonDir())).toBe(false);
  expect(mocks.stop).not.toHaveBeenCalled();
  expect(mocks.ios.delete).toHaveBeenCalledWith('ios-test', { signal: expect.any(AbortSignal) });
});

it.each([
  ['stop failed', () => Promise.reject(new Error('stop failed'))],
  ['A daemon is still registered', async () => ({ stopped: false, mode: 'not-running' })],
])('keeps the state of a daemon that failed to start and could not be stopped, and still deletes the instance: %s', async (reason, stop) => {
  mocks.ensure.mockImplementationOnce(async ({ stateDir }) => {
    await register(stateDir);
    throw new Error('connect denied');
  });
  mocks.stop.mockImplementationOnce(stop);
  const { message } = await limrun().acquire(request()).catch((error: unknown) => error) as Error;
  expect(message).toContain('connect denied');
  expect(message).toContain(`${reason}. Retained state at ${path.join(daemonDir(), 'state')}`);
  expect(existsSync(daemonDir())).toBe(true);
  expect(mocks.ios.delete).toHaveBeenCalledWith('ios-test', { signal: expect.any(AbortSignal) });
});

it('tolerates a read-model 404 while waiting for readiness', async () => {
  mocks.ios.create.mockResolvedValueOnce({ ...instance(), status: { state: 'creating' } });
  mocks.ios.get.mockRejectedValueOnce(new mocks.NotFoundError('not visible yet'));
  const provider = limrun();
  const lease = await provider.acquire(request());
  expect(mocks.ios.get).toHaveBeenCalledTimes(2);
  await provider.release(lease, cleanup());
});

it('still deletes the device if stopping the daemon fails, and reports the cleanup failure', async () => {
  const provider = limrun();
  const lease = await provider.acquire(request());
  mocks.stop.mockRejectedValueOnce(new Error('daemon did not stop'));
  await expect(provider.release(lease, cleanup())).rejects.toThrow(/Could not fully release.*daemon did not stop/);
  expect(mocks.ios.delete).toHaveBeenCalled();
  await provider.release(lease, cleanup());
});

it('treats a device that expired before release as already cleaned up', async () => {
  const provider = limrun();
  const lease = await provider.acquire(request());
  mocks.ios.delete.mockRejectedValueOnce(new mocks.NotFoundError('already gone'));
  await provider.release(lease, cleanup());
  await provider.release(lease, cleanup());
  expect(mocks.ios.delete).toHaveBeenCalledTimes(1);
});

it('refuses missing Android tools before allocating anything', async () => {
  mocks.androidTools.mockRejectedValueOnce(new Error('adb missing'));
  await expect(limrun().acquire(request({ platform: 'android' }))).rejects.toThrow(/adb missing/);
  expect(mocks.android.create).not.toHaveBeenCalled();
});
