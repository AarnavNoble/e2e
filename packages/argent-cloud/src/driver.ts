import { createAgentDeviceClient, ensureDaemon } from 'agent-device';

export interface DriverRequest {
  readonly stateDir: string;
  readonly platform: 'ios' | 'android';
  readonly deviceId: string;
}

process.once('message', (request: DriverRequest) => {
  void start(request).then(
    () => process.send?.({ ok: true }, () => process.disconnect?.()),
    (cause: unknown) => process.send?.({ error: describe(cause) }, () => process.disconnect?.()),
  );
});

function describe(cause: unknown): string {
  if (!(cause instanceof Error)) return String(cause);
  const details = 'details' in cause && typeof cause.details === 'object' && cause.details !== null ? cause.details as Record<string, unknown> : {};
  const extra = ['reason', 'startError', 'startupError', 'hint'].flatMap((key) => (details[key] === undefined ? [] : [`${key}: ${typeof details[key] === 'string' ? details[key] : JSON.stringify(details[key])}`]));
  return extra.length === 0 ? cause.message : `${cause.message} (${extra.join('; ')})`;
}

async function start({ stateDir, platform, deviceId }: DriverRequest): Promise<void> {
  await ensureDaemon({ stateDir, daemonTransport: 'auto' });
  const client = createAgentDeviceClient({ stateDir, daemonBaseUrl: '', daemonAuthToken: '', daemonTransport: 'auto' });
  const devices = await client.devices.list({ platform });
  if (!devices.some((device) => device.id === deviceId)) {
    throw new Error(`agent-device does not list Argent Cloud device ${deviceId}; it lists ${devices.map((device) => device.id).join(', ') || 'nothing'}`);
  }
}
