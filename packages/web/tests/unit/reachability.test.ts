import { once } from 'node:events';
import net, { type AddressInfo, type Server, type Socket } from 'node:net';
import tls from 'node:tls';
import { afterEach, describe, expect, it } from 'vitest';
import { connectionProblem } from '../../src/chromium/reachability.ts';
import { SELF_SIGNED } from '../helpers/tls.ts';

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

async function listen(server: Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  servers.push(server);
  return (server.address() as AddressInfo).port;
}

const probe = (url: string): ReturnType<typeof connectionProblem> => connectionProblem(url, new AbortController().signal);

describe('connectionProblem', () => {
  it('connects to a server that answers without sending it a byte', async () => {
    const server = net.createServer();
    const connected = once(server, 'connection') as Promise<[Socket]>;
    const port = await listen(server);
    expect(await probe(`http://127.0.0.1:${port}/orders?id=1`)).toBeUndefined();
    const [socket] = await connected;
    const closed = once(socket, 'close');
    socket.resume();
    await closed;
    expect(socket.bytesRead).toBe(0);
  });

  it('tells a server that is down from one whose certificate is not trusted', async () => {
    const port = await listen(net.createServer());
    await new Promise((resolve) => servers.pop()!.close(resolve));
    const secure = await listen(tls.createServer(SELF_SIGNED));
    const dropping = await listen(net.createServer((socket) => socket.destroy()));
    expect(await Promise.all([
      `http://127.0.0.1:${port}`, `http://app.localhost:${port}`, `https://127.0.0.1:${port}`, `https://127.0.0.1:${dropping}`, `https://127.0.0.1:${secure}`,
    ].map(probe))).toEqual([
      { code: 'ECONNREFUSED', unreachable: true },
      { code: 'ECONNREFUSED', unreachable: true },
      { code: 'ECONNREFUSED', unreachable: true },
      { code: 'ECONNRESET', unreachable: true },
      { code: 'DEPTH_ZERO_SELF_SIGNED_CERT', unreachable: false },
    ]);
  });

  it('drops a handshake that never ends once the call is aborted', async () => {
    const server = net.createServer();
    const connected = once(server, 'connection') as Promise<[Socket]>;
    const port = await listen(server);
    const controller = new AbortController();
    const probing = connectionProblem(`https://127.0.0.1:${port}`, controller.signal);
    const [socket] = await connected;
    const closed = new Promise((resolve) => socket.resume().on('error', () => undefined).once('close', resolve));
    controller.abort();
    expect(await probing).toBeUndefined();
    await closed;
  });
});
