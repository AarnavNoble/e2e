import net from 'node:net';
import tls from 'node:tls';

const UNREACHABLE_CODES: ReadonlySet<string> = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT']);

export interface ConnectionProblem {
  readonly code: string;
  readonly unreachable: boolean;
}

export function connectionProblem(url: string, signal: AbortSignal): Promise<ConnectionProblem | undefined> {
  const { protocol, hostname, port } = new URL(url);
  const secure = protocol === 'https:';
  if ((!secure && protocol !== 'http:') || signal.aborted) return Promise.resolve(undefined);
  const host = hostname.endsWith('.localhost') ? 'localhost' : hostname.replace(/^\[|\]$/g, '');
  const address = { host, port: Number(port || (secure ? 443 : 80)) };
  return new Promise((resolve) => {
    const socket = secure
      ? tls.connect({ ...address, rejectUnauthorized: true, ...(net.isIP(host) === 0 ? { servername: hostname } : {}) })
      : net.connect(address);
    const finish = (code?: string): void => {
      signal.removeEventListener('abort', abort);
      socket.destroy();
      resolve(code === undefined ? undefined : { code, unreachable: UNREACHABLE_CODES.has(code) });
    };
    const abort = (): void => finish();
    signal.addEventListener('abort', abort, { once: true });
    socket.once(secure ? 'secureConnect' : 'connect', () => finish());
    socket.on('error', ({ code }: NodeJS.ErrnoException) => finish(code));
  });
}
