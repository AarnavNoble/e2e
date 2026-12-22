import { execFile } from 'node:child_process';
import { access, constants, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import type { DeviceRequest } from '@e2e-dev/mobile';

const exec = promisify(execFile);

export interface Adb {
  readonly bin: string;
  readonly env: NodeJS.ProcessEnv;
}

export async function findAdb(env: DeviceRequest['env']): Promise<string | undefined> {
  const home = env['HOME'] || homedir();
  const sdks = [env['ANDROID_SDK_ROOT'], env['ANDROID_HOME'], process.platform === 'darwin' ? path.join(home, 'Library', 'Android', 'sdk') : path.join(home, 'Android', 'Sdk')];
  const directories = [
    ...(env['PATH'] ?? '').split(path.delimiter),
    ...sdks.map((sdk) => (sdk?.trim() ? path.join(sdk.trim(), 'platform-tools') : '')),
  ].filter((directory) => path.isAbsolute(directory));
  for (const directory of directories) {
    const bin = path.join(directory, 'adb');
    if (await stat(bin).then((found) => found.isFile(), () => false) && await access(bin, constants.X_OK).then(() => true, () => false)) return bin;
  }
  return undefined;
}

async function adb({ bin, env }: Adb, args: readonly string[], signal?: AbortSignal, timeout = 15_000): Promise<string> {
  try {
    const { stdout, stderr } = await exec(bin, [...args], { env, timeout, ...(signal === undefined ? {} : { signal }) });
    return `${stdout}${stderr}`.trim();
  } catch (cause) {
    if (signal?.aborted) throw signal.reason;
    const said = typeof cause === 'object' && cause !== null && 'stderr' in cause ? String(cause.stderr).trim() : '';
    throw new Error(`adb ${args.join(' ')} failed: ${said || (cause instanceof Error ? cause.message : String(cause))}`, { cause });
  }
}

export async function startServer(tool: Adb, signal: AbortSignal): Promise<void> {
  await adb(tool, ['start-server'], signal, 30_000);
}

export async function connect(tool: Adb, serial: string, signal: AbortSignal, timeoutMs = 60_000): Promise<void> {
  await disconnect(tool, serial);
  let said = '';
  for (const deadline = Date.now() + timeoutMs; Date.now() < deadline;) {
    said = await adb(tool, ['connect', serial], signal).catch(failure(signal));
    const state = await adb(tool, ['-s', serial, 'get-state'], signal).catch(failure(signal));
    if (state === 'device') return;
    said = `${said}; ${state}`;
    await sleep(500, undefined, { signal }).catch(() => { throw signal.reason; });
  }
  throw new Error(`adb cannot reach the Argent Cloud emulator at ${serial}: ${said}${/unauthorized/.test(said) ? '. The running adb server uses another key than ~/.android/adbkey: run `adb kill-server` and try again' : ''}`);
}

function failure(signal: AbortSignal): (cause: unknown) => string {
  return (cause) => {
    if (signal.aborted) throw signal.reason;
    return cause instanceof Error ? cause.message : String(cause);
  };
}

export async function disconnect(tool: Adb, serial: string): Promise<void> {
  await adb(tool, ['disconnect', serial]).catch(() => {});
}

export async function touch(tool: Adb, serial: string, signal: AbortSignal): Promise<void> {
  await adb(tool, ['-s', serial, 'shell', 'true'], signal);
}

export async function reversePort(tool: Adb, serial: string, port: number, signal: AbortSignal): Promise<void> {
  await adb(tool, ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], signal);
}
