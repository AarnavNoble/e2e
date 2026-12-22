import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAgentDeviceClient, stopDaemon, type DaemonStopReport, type ensureDaemon, type LeaseAllocateOptions, type LeaseScopedOptions } from 'agent-device';
import { message as messageOf } from '../errors.ts';
import type { AgentDeviceHost } from '../local-host.ts';
import { field } from './package.ts';
import { leaseSession } from './session.ts';

export type LeaseDaemon = Awaited<ReturnType<typeof ensureDaemon>>;

async function readRegistration(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (field(error, 'code') === 'ENOENT') return undefined;
    throw error;
  }
}

function daemonIdentity(record: unknown): { pid: number; processStartTime: string } | undefined {
  const pid = field(record, 'pid');
  const processStartTime = field(record, 'processStartTime');
  if (typeof pid !== 'number' || typeof processStartTime !== 'string') return undefined;
  return Number.isSafeInteger(pid) && pid > 0 && processStartTime.trim() !== '' ? { pid, processStartTime } : undefined;
}

export async function stopAfterFailedStart(stateDir: string, host: AgentDeviceHost, signal: AbortSignal): Promise<void> {
  const file = join(stateDir, 'daemon.json');
  try {
    const contents = await readRegistration(file);
    if (contents === undefined) return;
    const daemon = daemonIdentity(JSON.parse(contents));
    if (daemon === undefined) throw new Error('Missing daemon identity');
    const report = await stopDaemon({ stateDir, daemon, started: true }, { clean: true, host, signal });
    if (!report.stopped && await readRegistration(file) !== undefined) throw new Error('A daemon is still registered');
  } catch (cause) {
    throw new Error(`Could not confirm daemon exit: ${messageOf(cause)}. Retained state at ${stateDir}`, { cause });
  }
}

interface LeaseGrant {
  leaseId: string;
  tenantId: string;
  runId: string;
  retainOnClose: boolean;
}

export async function allocateLease(daemon: LeaseDaemon, host: AgentDeviceHost, options: LeaseAllocateOptions): Promise<LeaseGrant> {
  const { stateDir } = daemon;
  const lease = await createAgentDeviceClient({ stateDir, session: leaseSession(stateDir) }, { host }).leases.allocate(options);
  return { leaseId: lease.leaseId, tenantId: lease.tenantId, runId: lease.runId, retainOnClose: lease.retainOnClose === true };
}

export interface StopLeaseDaemonOptions {
  readonly sessionEnded?: boolean;
}

export class ProviderReleaseWarningError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderReleaseWarningError';
  }
}

export async function releaseLease(stateDir: string, host: AgentDeviceHost, scope: LeaseScopedOptions, signal: AbortSignal): Promise<boolean> {
  const client = createAgentDeviceClient({ stateDir, session: leaseSession(stateDir) }, { host });
  const { released, provider } = await client.leases.release({ ...scope, signal });
  const warnings = releaseWarnings(provider);
  if (warnings.length > 0) throw new ProviderReleaseWarningError(warnings.join('; '));
  return released;
}

type ReleasedProvider = Awaited<ReturnType<ReturnType<typeof createAgentDeviceClient>['leases']['release']>>['provider'];

function releaseWarnings(provider: ReleasedProvider): string[] {
  const raw = field(provider, 'warnings');
  if (!Array.isArray(raw)) return [];
  const messages: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.length > 0) {
      messages.push(entry);
      continue;
    }
    const message = field(entry, 'message');
    if (typeof message !== 'string' || message.length === 0) continue;
    const code = field(entry, 'code');
    messages.push(typeof code === 'string' && code.length > 0 ? `${code}: ${message}` : message);
  }
  return messages;
}

export async function stopLeaseDaemon(
  daemon: LeaseDaemon,
  host: AgentDeviceHost,
  leaseId: string | undefined,
  label: string,
  signal: AbortSignal,
  options?: StopLeaseDaemonOptions,
): Promise<void> {
  assertSessionsEnded(await stopDaemon(daemon, { clean: true, host, signal }), leaseId, label, options);
}

export function assertSessionsEnded(
  report: DaemonStopReport,
  leaseId: string | undefined,
  label: string,
  options?: StopLeaseDaemonOptions,
): void {
  const sessionEnded = options?.sessionEnded === true;
  const detail = report.warnings.length === 0 ? '' : `: ${report.warnings.join(' ')}`;
  if (report.mode === 'not-running') {
    if (leaseId === undefined || sessionEnded) return;
    throw new Error(`agent-device found no daemon running for lease ${leaseId}, so nothing confirms its ${label} session ended${detail}`);
  }
  const { pending, status, released } = report.providerReleases;
  if (pending !== null && pending.length > 0) throw new Error(`agent-device stopped without ending ${pending.length} ${label} session(s)`);
  if (!(status === 'completed' && pending !== null) && !(sessionEnded && status === 'unknown')) {
    throw new Error(`agent-device could not confirm its ${label} sessions ended${detail}`);
  }
  if (leaseId === undefined || sessionEnded) return;
  if (released.some((entry) => entry.leaseId === leaseId)) return;
  throw new Error(`agent-device stopped without listing lease ${leaseId} as released, so nothing confirms its ${label} session ended`);
}
