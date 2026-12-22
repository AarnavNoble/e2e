import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import type { DeviceRequest } from '@e2e-dev/mobile';
import { agentDevice, startDaemon, stopDaemon } from '../../src/daemon.ts';
import { argent, RUNNER_SHA256 } from '../../src/provider.ts';

const noClient = (): string => { throw new Error('There is no argent-cloud build for this test'); };
const clientModule = vi.hoisted(() => ({ binaryPath: (): string => { throw new Error('unset'); } }));
vi.mock('argent-cloud', () => ({ binaryPath: () => clientModule.binaryPath() }));

const installLeasedApp = vi.hoisted(() => vi.fn(async (request: { appPath?: string }, lease: object) => (request.appPath === undefined ? lease : { ...lease, installedApp: 'dev.e2e.hello' })));
vi.mock('@e2e-dev/mobile/lease', () => ({ installLeasedApp }));

vi.mock('../../src/daemon.ts', async (importActual) => ({
  ...await importActual<typeof import('../../src/daemon.ts')>(),
  startDaemon: vi.fn(async () => {}),
  stopDaemon: vi.fn(async () => { await appendFile(calls, 'agent-device daemon stop\n'); }),
}));

let root: string;
let client: string;
let calls: string;

const FAKE = `#!/bin/sh
echo "$*" >>"$FAKE_CALLS"
echo "$ARGENT_CLOUD_SESSION $ARGENT_CLOUD_API_KEY" >>"$FAKE_CALLS.env"
echo "$ARGENT_CLOUD_CLIENT" >>"$FAKE_CALLS.client"
case "$1 $2" in
  "login ") [ -z "$FAKE_LOGIN_FAILS" ] || { echo "error: key $ARGENT_CLOUD_API_KEY refused" >&2; exit 1; }; echo "Logged in." ;;
  "logout ") [ -z "$FAKE_LOGOUT_FAILS" ] || exit 1 ;;
  "acquire --platform") mkdir "$FAKE_CALLS.acquiring" || { echo "error: cannot bind 127.0.0.1:15555: Address already in use" >&2; exit 1; }
    sleep 0.2; rmdir "$FAKE_CALLS.acquiring"
    port=15555; [ ! -e "$FAKE_CALLS.first" ] || port=15565; : >"$FAKE_CALLS.first"
    echo '{"lease_id":"l1","platform":"android","adb_serial":"127.0.0.1:'"$port"'","config":{"label":"Pixel 10","api_level":37}}' ;;
  "acquire "*) echo '{"lease_id":"l1","platform":"ios","machine_id":"m1","held_here":true}' ;;
  "install-shims --dir") echo "install-shims ran" >>"\${3%/*}/shims.log"
    # Its plutil, which the lease's plutil runs off macOS: plists here are JSON already.
    mkdir -p "$3" && printf '#!/bin/sh\nexec cat "$5"\n' >"$3/plutil" && chmod +x "$3/plutil" ;;
  "reverse start") [ -n "$FAKE_REVERSE_OK" ] || { echo "error: reverse refused" >&2; exit 1; } ;;
  "simctl list") [ -z "$FAKE_TRUNCATED_STATE" ] || { d=$(echo "$FAKE_TRUNCATED_STATE"/e2e-argent-*)/argent-xcodebuild-x; mkdir "$d" && printf '{"pid":' >"$d/state.json"; }
    echo '{"devices":{"com.apple.CoreSimulator.SimRuntime.iOS-26-0":[{"udid":"U1","name":"'"$FAKE_SIMULATOR"'","state":"Booted"}]}}' ;;
esac
`;

const FAKE_ADB = `#!/bin/sh
echo "adb $*" >>"$FAKE_CALLS"
case "$*" in
  start-server) mkdir "$FAKE_CALLS.starting" || { echo "* failed to start daemon" >&2; exit 1; }; sleep 0.2; rmdir "$FAKE_CALLS.starting" ;;
  *get-state) if [ -n "$FAKE_ADB_LATE" ] && [ ! -e "$FAKE_CALLS.late" ]; then : >"$FAKE_CALLS.late"; echo "error: device offline" >&2; exit 1; fi; echo device ;;
esac
`;

async function fakeAdb(directory: string): Promise<string> {
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'adb'), FAKE_ADB);
  await chmod(path.join(directory, 'adb'), 0o755);
  return directory;
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'argent-provider-'));
  client = path.join(root, 'bin', 'argent-cloud');
  calls = path.join(root, 'calls');
  await mkdir(path.dirname(client));
  await writeFile(client, FAKE);
  await chmod(client, 0o755);
  await writeFile(calls, '');
  vi.stubEnv('TMPDIR', root);
  vi.stubEnv('HOME', root);
  vi.stubEnv('XDG_CACHE_HOME', '');
  await mkdir(path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app'), { recursive: true });
  await writeFile(path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app', 'Info.plist'), '');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(root, { recursive: true, force: true });
});

const request = (overrides: Partial<DeviceRequest> = {}, env: DeviceRequest['env'] = {}): DeviceRequest => ({
  platform: 'ios', runId: 'run-a', targetName: 'ios', slot: 0, slots: 1, agentDeviceVersion: agentDevice().version,
  projectRoot: root, signal: new AbortController().signal, log: vi.fn(),
  env: { ARGENT_CLOUD_API_KEY: 'key', PATH: process.env['PATH'], ARGENT_CLOUD_BIN: client, FAKE_CALLS: calls, FAKE_SIMULATOR: 'iPhone 17', ...env },
  ...overrides,
});

const recorded = async () => (await readFile(calls, 'utf8')).split('\n').filter(Boolean);
const leaseDirs = async () => (await readdir(root)).filter((entry) => entry.startsWith('e2e-argent-'));

it.each<[string, Partial<DeviceRequest>, DeviceRequest['env']]>([
  ['no API key', {}, { ARGENT_CLOUD_API_KEY: '' }],
  ['an Android target without adb', { platform: 'android' }, { PATH: '/nonexistent' }],
  ['another agent-device version', { agentDeviceVersion: '0.0.1' }, {}],
  ['a missing build', { appPath: '/nonexistent/App.app' }, {}],
  ['no argent-cloud', {}, { ARGENT_CLOUD_BIN: '/nonexistent/argent-cloud' }],
  ['a directory as argent-cloud', {}, { ARGENT_CLOUD_BIN: '.' }],
  ['a DEVELOPER_DIR without Xcode', {}, { DEVELOPER_DIR: '/nonexistent/Developer' }],
])('refuses %s as a configuration error before calling argent-cloud', async (_, overrides, env) => {
  await expect(argent().acquire(request(overrides, env))).rejects.toMatchObject({ name: 'ConfigurationError', code: 'INVALID_CONFIG' });
  expect(await recorded()).toEqual([]);
  expect(await leaseDirs()).toEqual([]);
});

it.each([
  { acquireTimeout: 0 }, { acquireTimeout: Number.NaN }, { reversePorts: [70_000] }, { reversePorts: '8081' as unknown as number[] },
  { device: 123 as unknown as string }, { device: ' ' }, { argentCloud: true as unknown as string }, { argentCloud: ' ' },
  { apiLevel: 36.5 }, { apiLevel: '36' as unknown as number },
])('refuses option %o as a configuration error', (options) => {
  expect(() => argent(options)).toThrow(expect.objectContaining({ name: 'ConfigurationError', code: 'INVALID_CONFIG' }));
});

it('refuses apiLevel on an iOS target before calling argent-cloud', async () => {
  await expect(argent({ apiLevel: 36 }).acquire(request())).rejects.toMatchObject({ code: 'INVALID_CONFIG', message: expect.stringMatching(/apiLevel is for Android/) });
  expect(await recorded()).toEqual([]);
});

const keptLogs = (log: ReturnType<typeof vi.fn>) => log.mock.calls.map(([line]) => /diagnostic logs in (\S+)/.exec(String(line))?.[1]).find(Boolean);

it('logs out, stops the session daemon and removes the lease when acquire fails after login, with no logs to keep before the shims ran', async () => {
  const log = vi.fn();
  await expect(argent({ device: 'iPhone 99' }).acquire(request({ log }))).rejects.toThrow(/no simulator named "iPhone 99"/);
  const made = await recorded();
  expect(made.slice(0, 2)).toEqual(['login', 'acquire --timeout 600 --json']);
  expect(made.slice(-2)).toEqual(['logout', 'daemon stop']);
  expect(await leaseDirs()).toEqual([]);
  expect(keptLogs(log)).toBeUndefined();
});

it('makes no logout when login failed, still stops the session daemon, and leaves the API key out of the error', async () => {
  const failure = argent().acquire(request({}, { FAKE_LOGIN_FAILS: '1', ARGENT_CLOUD_API_KEY: 'secret-key' }));
  await expect(failure).rejects.toThrow(/argent-cloud login failed: error: key \[ARGENT_CLOUD_API_KEY\] refused/);
  await expect(failure).rejects.not.toThrow(/secret-key/);
  expect(await recorded()).toEqual(['login', 'daemon stop']);
  expect(await leaseDirs()).toEqual([]);
});

it('still stops the session daemon when logout fails, and hands the lease to its watchdog at once', async () => {
  await expect(argent({ device: 'iPhone 99' }).acquire(request({}, { FAKE_LOGOUT_FAILS: '1' }))).rejects.toThrow(/argent-cloud logout failed/);
  expect((await recorded()).slice(-2)).toEqual(['logout', 'daemon stop']);
  const [dir] = await leaseDirs();
  expect(await readdir(path.join(root, dir!))).toContain('unreleased');
});

it('logs out when a runner shim left a truncated state file in the lease', async () => {
  await expect(argent({ device: 'iPhone 99' }).acquire(request({}, { FAKE_TRUNCATED_STATE: root }))).rejects.toThrow(/no simulator named "iPhone 99"/);
  expect((await recorded()).slice(-2)).toEqual(['logout', 'daemon stop']);
});

it('names itself to Argent Cloud with its package version', async () => {
  await expect(argent({ device: 'iPhone 99' }).acquire(request())).rejects.toThrow(/no simulator named "iPhone 99"/);
  const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  expect(new Set((await readFile(`${calls}.client`, 'utf8')).split('\n').filter(Boolean))).toEqual(new Set([`e2e-argent/${version}`]));
});

it('runs an ARGENT_CLOUD_BIN path relative to the project root', async () => {
  await expect(argent({ device: 'iPhone 99' }).acquire(request({}, { ARGENT_CLOUD_BIN: 'bin/argent-cloud' }))).rejects.toThrow(/no simulator/);
  expect((await recorded())[0]).toBe('login');
});

const cache = () => path.join(root, ...(process.platform === 'darwin' ? ['Library', 'Caches'] : ['.cache']), 'e2e-argent');
const packageClient = () => {
  clientModule.binaryPath = () => client;
  onTestFinished(() => { clientModule.binaryPath = noClient; });
};

it('runs the argent-cloud package\'s client in place when ARGENT_CLOUD_BIN is blank', async () => {
  packageClient();
  await expect(argent({ device: 'iPhone 99' }).acquire(request({}, { ARGENT_CLOUD_BIN: ' ', PATH: '/usr/bin:/bin' }))).rejects.toThrow(/no simulator/);
  expect((await recorded())[0]).toBe('login');
});

it('refuses a machine the argent-cloud package has no client for as a configuration error, before leasing', async () => {
  clientModule.binaryPath = noClient;
  await expect(argent().acquire(request({}, { ARGENT_CLOUD_BIN: undefined }))).rejects.toMatchObject({ name: 'ConfigurationError', code: 'INVALID_CONFIG', message: expect.stringMatching(/no argent-cloud build/) });
  expect(await recorded()).toEqual([]);
  expect(await leaseDirs()).toEqual([]);
});

it('says how to get past a first run that cannot reach github.com, before leasing', async () => {
  pinRunner();
  await rm(path.join(cache(), `runner-${agentDevice().version}`), { recursive: true });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
  await expect(argent().acquire(request())).rejects.toThrow(/fetch failed\. .*release-assets\.githubusercontent\.com.*#troubleshooting/);
  expect(await recorded()).toEqual([]);
  expect(await leaseDirs()).toEqual([]);
});

it('runs argent-cloud in the lease session with the resolved key, over ARGENT_CLOUD_ names in the run environment', async () => {
  await expect(argent({ device: 'iPhone 99' }).acquire(request({}, { ARGENT_CLOUD_SESSION: 'shared', ARGENT_CLOUD_API_KEY: ' key ' }))).rejects.toThrow(/no simulator/);
  const used = new Set((await readFile(`${calls}.env`, 'utf8')).split('\n').filter(Boolean));
  expect([...used]).toEqual([expect.stringMatching(/^e2e-[0-9a-f]{12} key$/)]);
});

it('rejects a runner archive that does not match the release sha256 before leasing, and does not cache it', async () => {
  pinRunner();
  await rm(path.join(cache(), `runner-${agentDevice().version}`), { recursive: true });
  const fetch = vi.fn(async () => new Response('not the runner'));
  vi.stubGlobal('fetch', fetch);
  await expect(argent().acquire(request())).rejects.toThrow(/does not match the runner sha256 pinned/);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(await recorded()).toEqual([]);
  expect(await leaseDirs()).toEqual([]);
  expect((await readdir(cache())).filter((entry) => entry.includes('runner-'))).toEqual([]);
});

function pinRunner(sha256?: string): void {
  const version = agentDevice().version;
  const pinned = RUNNER_SHA256[version];
  RUNNER_SHA256[version] = sha256 ?? pinned ?? '0'.repeat(64);
  onTestFinished(() => {
    if (pinned === undefined) delete RUNNER_SHA256[version];
    else RUNNER_SHA256[version] = pinned;
  });
}

async function stubRunnerRelease(): Promise<ReturnType<typeof vi.fn>> {
  const version = agentDevice().version;
  const staged = path.join(root, 'staged');
  await mkdir(path.join(staged, `agent-device-ios-runner-${version}.app`), { recursive: true });
  await writeFile(path.join(staged, `agent-device-ios-runner-${version}.app`, 'Info.plist'), '');
  await promisify(execFile)('tar', ['-czf', path.join(root, 'runner.tar.gz'), '-C', staged, '.']);
  const archive = await readFile(path.join(root, 'runner.tar.gz'));
  pinRunner(createHash('sha256').update(archive).digest('hex'));
  const fetch = vi.fn(async () => new Response(archive));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('pins the sha256 of the runner of every agent-device it accepts', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')) as { peerDependencies: Record<string, string> };
  const installed = agentDevice().version;
  for (const version of [...(installed.includes('-') ? [] : [installed]), ...manifest.peerDependencies['agent-device']!.split('||').map((range) => range.trim())]) {
    expect(RUNNER_SHA256[version], version).toMatch(/^[0-9a-f]{64}$/);
  }
});

it('downloads the runner into a cache that does not exist yet, with ARGENT_CLOUD_BIN set', async () => {
  await rm(cache(), { recursive: true });
  await stubRunnerRelease();
  await expect(argent({ device: 'iPhone 99' }).acquire(request())).rejects.toThrow(/no simulator named "iPhone 99"/);
  expect((await stat(path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app', 'Info.plist'))).isFile()).toBe(true);
});

it('downloads the runner again over one left without its Info.plist', async () => {
  await rm(path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app', 'Info.plist'));
  const fetch = await stubRunnerRelease();
  await expect(argent({ device: 'iPhone 99' }).acquire(request())).rejects.toThrow(/no simulator named "iPhone 99"/);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect((await stat(path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app', 'Info.plist'))).isFile()).toBe(true);
});

it('leaves a runner another process published while it waited for the cache lock', async () => {
  const app = path.join(cache(), `runner-${agentDevice().version}`, 'Runner.app');
  await rm(path.join(app, 'Info.plist'));
  await writeFile(path.join(app, 'being published'), '');
  const lock = `${path.dirname(app)}.lock`;
  await writeFile(lock, 'another-host 1 holder');
  await stubRunnerRelease();
  const acquired = argent({ device: 'iPhone 99' }).acquire(request());
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect((await stat(path.join(app, 'being published'))).isFile()).toBe(true);
  await writeFile(path.join(app, 'Info.plist'), 'published elsewhere');
  await rm(lock);
  await expect(acquired).rejects.toThrow(/no simulator named "iPhone 99"/);
  expect(await readFile(path.join(app, 'Info.plist'), 'utf8')).toBe('published elsewhere');
});

it('downloads the runner once for leases that start together on a cold cache', async () => {
  await rm(cache(), { recursive: true });
  const fetch = await stubRunnerRelease();
  const provider = argent({ device: 'iPhone 99' });
  const results = await Promise.allSettled([provider.acquire(request()), provider.acquire(request({ slot: 1 }))]);
  expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('keeps the logs of a lease that failed after its shims ran, readable by this user only', async () => {
  const log = vi.fn();
  await expect(argent({ reversePorts: [8081] }).acquire(request({ log }))).rejects.toThrow(/reverse refused/);
  const kept = keptLogs(log);
  expect(await readFile(path.join(kept!, 'shims.log'), 'utf8')).toContain('install-shims ran');
  expect((await stat(path.dirname(kept!))).mode & 0o777).toBe(0o700);
  expect((await recorded()).slice(-2)).toEqual(['logout', 'daemon stop']);
});

it('installs the build on the leased simulator, opens the reverse ports, and on release stops the daemon, logs out and removes the lease', async () => {
  const app = path.join(root, 'HelloApp.app');
  await mkdir(app);
  await writeFile(path.join(app, 'Info.plist'), JSON.stringify({ CFBundleIdentifier: 'dev.e2e.hello' }));
  const provider = argent({ reversePorts: [8081] });
  const lease = await provider.acquire(request({ appPath: app }, { FAKE_REVERSE_OK: '1' }));
  const [dir] = await leaseDirs();
  expect(lease).toEqual({ id: expect.stringMatching(/^e2e-/), client: { stateDir: path.join(root, dir!, 'state') }, deviceId: 'U1', installedApp: 'dev.e2e.hello' });
  expect(await recorded()).toEqual(expect.arrayContaining(['reverse start U1 8081', `simctl install U1 ${app}`]));
  const clientLink = path.join(root, dir!, 'argent-cloud');
  expect(vi.mocked(startDaemon)).toHaveBeenCalledWith({ stateDir: path.join(root, dir!, 'state'), platform: 'ios', deviceId: 'U1' }, expect.objectContaining({ ARGENT_CLOUD_BIN: clientLink }), expect.anything());
  expect(await realpath(clientLink)).toBe(await realpath(client));

  await provider.release(lease, { runId: 'run-a', targetName: 'ios', env: {}, signal: new AbortController().signal, log: vi.fn() });
  expect(vi.mocked(stopDaemon)).toHaveBeenCalledWith(path.join(root, dir!, 'state'), expect.anything(), expect.anything());
  expect((await recorded()).slice(-3)).toEqual(['agent-device daemon stop', 'logout', 'daemon stop']);
  expect(await leaseDirs()).toEqual([]);
});

it('creates its cache private to this user under a umask that lets the group write', async () => {
  pinRunner();
  await rm(cache(), { recursive: true });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
  const umask = process.umask(0o002);
  try {
    await expect(argent().acquire(request())).rejects.toThrow(/could not download/);
  } finally {
    process.umask(umask);
  }
  expect((await stat(cache())).mode & 0o777).toBe(0o700);
  await chmod(cache(), 0o775);
  await expect(argent().acquire(request())).rejects.toThrow(/could not download/);
  expect((await stat(cache())).mode & 0o777).toBe(0o700);
});

it.runIf(process.platform === 'linux')('keeps its downloads in the run environment\'s XDG_CACHE_HOME', async () => {
  pinRunner();
  vi.stubEnv('XDG_CACHE_HOME', path.join(root, 'not-the-run'));
  const xdg = path.join(root, 'xdg');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
  await expect(argent().acquire(request({}, { XDG_CACHE_HOME: xdg }))).rejects.toThrow(`copy ${path.join(xdg, 'e2e-argent', 'runner-*')} from`);
});

const android = (overrides: Partial<DeviceRequest> = {}, env: DeviceRequest['env'] = {}) =>
  request({ platform: 'android', targetName: 'android', ...overrides }, { PATH: '/usr/bin:/bin', ANDROID_HOME: path.join(root, 'sdk'), ...env });
const releaseContext = () => ({ runId: 'run-a', targetName: 'android', env: {}, signal: new AbortController().signal, log: vi.fn() });

it('leases an Android emulator through the SDK\'s adb without the iOS runner, installs the build, and on release disconnects adb and logs out', async () => {
  const platformTools = await fakeAdb(path.join(root, 'sdk', 'platform-tools'));
  await rm(cache(), { recursive: true });
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const apk = path.join(root, 'app.apk');
  await writeFile(apk, '');
  const provider = argent({ device: 'pixel_tablet', apiLevel: 35, reversePorts: [8081] });
  const lease = await provider.acquire(android({ appPath: apk }, { FAKE_ADB_LATE: '1' }));
  const [dir] = await leaseDirs();
  const stateDir = path.join(root, dir!, 'state');
  expect(lease).toEqual({ id: expect.stringMatching(/^e2e-/), client: { stateDir }, deviceId: '127.0.0.1:15555', installedApp: 'dev.e2e.hello' });
  expect(fetch).not.toHaveBeenCalled();
  const made = await recorded();
  expect(made).toContain('acquire --platform android --no-adb --timeout 600 --json --device pixel_tablet --api-level 35');
  expect(made.at(-1)).toBe('adb -s 127.0.0.1:15555 reverse tcp:8081 tcp:8081');
  const [started, env] = vi.mocked(startDaemon).mock.lastCall!;
  expect(started).toEqual({ stateDir, platform: 'android', deviceId: '127.0.0.1:15555' });
  expect(env['PATH']).toBe(`${platformTools}:/usr/bin:/bin`);
  expect(env['NODE_OPTIONS']).toBeUndefined();

  await provider.release(lease, releaseContext());
  expect((await recorded()).slice(-4)).toEqual(['agent-device daemon stop', 'adb disconnect 127.0.0.1:15555', 'logout', 'daemon stop']);
  expect(await leaseDirs()).toEqual([]);
});

it('asks for one emulator at a time, so workers that start together do not race to start adb or for a local port', async () => {
  await fakeAdb(path.join(root, 'sdk', 'platform-tools'));
  const provider = argent();
  const leases = await Promise.all([provider.acquire(android({ slots: 2 })), provider.acquire(android({ slot: 1, slots: 2 }))]);
  expect(new Set(leases.map((lease) => lease.deviceId))).toEqual(new Set(['127.0.0.1:15555', '127.0.0.1:15565']));
  for (const lease of leases) await provider.release(lease, releaseContext());
});

it('releases the emulator when its app does not install', async () => {
  await fakeAdb(path.join(root, 'sdk', 'platform-tools'));
  installLeasedApp.mockRejectedValueOnce(new Error('INSTALL_FAILED_TEST'));
  await expect(argent().acquire(android())).rejects.toThrow(/INSTALL_FAILED_TEST/);
  expect((await recorded()).slice(-3)).toEqual(['adb disconnect 127.0.0.1:15555', 'logout', 'daemon stop']);
});
