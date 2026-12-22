import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

export interface MoliServeOptions {
  readonly binary: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly layout: boolean;
  readonly loadResources: boolean;
  readonly args: readonly string[];
  readonly startupTimeoutMs: number;
  readonly signal: AbortSignal;
}

export interface MoliServer {
  readonly cdpEndpoint: string;
  readonly version: string;
  stop(graceMs: number): Promise<void>;
}

const HOST = '127.0.0.1';
const POLL_MS = 50;
const PROBE_TIMEOUT_MS = 500;
const STDERR_CAP = 64 * 1024;
const STDERR_DRAIN_MS = 1_000;
const startingPorts = new Set<number>();

export async function serveMoli(options: MoliServeOptions): Promise<MoliServer> {
  const deadline = Date.now() + options.startupTimeoutMs;
  for (;;) {
    throwIfCancelled(options.signal);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`no free port for Moli within ${options.startupTimeoutMs}ms`);
    const port = await reserveMoliPort();
    if (port === undefined) {
      await sleep(Math.min(POLL_MS, remaining));
      continue;
    }
    try {
      return await startMoli(options, port, deadline);
    } finally {
      startingPorts.delete(port);
    }
  }
}

async function startMoli(options: MoliServeOptions, port: number, deadline: number): Promise<MoliServer> {
  throwIfCancelled(options.signal);
  const args = [
    'serve', '--host', HOST, '--port', String(port),
    ...(options.layout ? ['--layout'] : []),
    ...(options.loadResources ? ['--resource'] : []),
    ...options.args,
  ];
  const child = spawn(options.binary, args, {
    env: options.env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const stderr = collectMoliStderr(child);
  const exited = new Promise<{ readonly exit: string }>((resolve, reject) => {
    child.once('error', (cause) => reject(new Error(`could not start ${options.binary}: ${cause.message}`)));
    child.once('exit', (code, signal) => resolve({ exit: signal ?? `code ${code}` }));
  });
  const cdpEndpoint = `http://${HOST}:${port}`;
  const polling = new AbortController();
  const stop = (graceMs: number): Promise<void> => stopMoliProcess(child, graceMs);
  try {
    const answer = await Promise.race([
      waitForMoliVersion(`${cdpEndpoint}/json/version`, deadline, options.startupTimeoutMs, AbortSignal.any([options.signal, polling.signal])),
      exited,
    ]);
    if (typeof answer !== 'string') {
      polling.abort();
      await drained(child, STDERR_DRAIN_MS);
      const details = stderr().trim();
      throw new Error(`${options.binary} exited with ${answer.exit} before its CDP server answered${details === '' ? '' : `:\n${details}`}`);
    }
    throwIfCancelled(options.signal);
    return { cdpEndpoint, version: answer, stop };
  } catch (cause) {
    await stop(1_000);
    throw cause;
  } finally {
    polling.abort();
  }
}

function collectMoliStderr(child: ChildProcess): () => string {
  const chunks: Buffer[] = [];
  let size = 0;
  child.stderr?.on('data', (chunk: Buffer) => {
    if (size >= STDERR_CAP) return;
    const kept = chunk.subarray(0, STDERR_CAP - size);
    chunks.push(kept);
    size += kept.length;
  });
  return () => Buffer.concat(chunks).toString('utf8');
}

function drained(child: ChildProcess, graceMs: number): Promise<void> {
  const stream = child.stderr;
  if (stream === null || stream.closed) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      stream.off('close', done);
      resolve();
    };
    const timer = setTimeout(done, graceMs);
    stream.once('close', done);
  });
}

async function waitForMoliVersion(url: string, deadline: number, timeoutMs: number, signal: AbortSignal): Promise<string> {
  for (;;) {
    throwIfCancelled(signal);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`the Moli CDP server did not answer on ${url} within ${timeoutMs}ms`);
    try {
      const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(Math.min(PROBE_TIMEOUT_MS, remaining))]) });
      if (response.ok) {
        const body: unknown = await response.json();
        const hasDebugger = typeof body === 'object' && body !== null && 'webSocketDebuggerUrl' in body;
        if (hasDebugger && typeof body.webSocketDebuggerUrl === 'string' && body.webSocketDebuggerUrl !== '') {
          return 'Moli-Version' in body && typeof body['Moli-Version'] === 'string' ? body['Moli-Version'] : 'unknown';
        }
      }
    } catch {
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(POLL_MS, Math.max(0, deadline - Date.now()))));
  }
}

function throwIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new Error('cancelled before the Moli CDP server answered');
}

async function stopMoliProcess(child: ChildProcess, graceMs: number): Promise<void> {
  if (child.pid === undefined) return;
  const exited = child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve()
    : new Promise<void>((resolve) => child.once('exit', () => resolve()));
  signalMoliProcess(child, 'SIGTERM');
  const deadline = Date.now() + graceMs;
  while (moliProcessGroupRunning(child)) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      signalMoliProcess(child, 'SIGKILL');
      break;
    }
    await sleep(Math.min(POLL_MS, remaining));
  }
  await exited;
}

function moliProcessGroupRunning(child: ChildProcess): boolean {
  if (process.platform === 'win32') return child.exitCode === null && child.signalCode === null;
  if (child.pid === undefined) return false;
  try {
    process.kill(-child.pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signalMoliProcess(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid === undefined) return;
  try {
    if (process.platform === 'win32') child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch {
  }
}

function reserveMoliPort(): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, HOST, () => {
      const address = probe.address();
      const port = typeof address === 'object' && address !== null ? address.port : undefined;
      if (port === undefined) {
        probe.close(() => reject(new Error('no free port for Moli')));
        return;
      }
      if (startingPorts.has(port)) {
        probe.close(() => resolve(undefined));
        return;
      }
      startingPorts.add(port);
      probe.close(() => resolve(port));
    });
  });
}
