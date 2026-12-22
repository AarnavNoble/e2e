import type { StopDaemonOptions } from 'agent-device';

export type AgentDeviceHost = NonNullable<StopDaemonOptions['host']>;

const REMOTE_DAEMON_SETTINGS = [
  'AGENT_DEVICE_DAEMON_BASE_URL',
  'AGENT_DEVICE_DAEMON_AUTH_TOKEN',
  'AGENT_DEVICE_DAEMON_TRANSPORT',
  'AGENT_DEVICE_DAEMON_SERVER_MODE',
] as const;

export function localHost(env: NodeJS.ProcessEnv = process.env): AgentDeviceHost {
  const local = { ...env };
  for (const key of REMOTE_DAEMON_SETTINGS) delete local[key];
  return { env: local, cwd: process.cwd() };
}
