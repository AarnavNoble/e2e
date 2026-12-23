import { connect, createServer, type Server } from 'node:net';

const FIRST_PORT = 20_000;
const FIRST_EPHEMERAL_PORT = 32_768;
const BLOCK_SIZE = 200;
const CONNECT_TIMEOUT_MS = 500;

async function inUse(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: CONNECT_TIMEOUT_MS });

    socket.once('error', () => resolve(false));

    for (const event of ['connect', 'timeout']) {
      socket.once(event, () => {
        socket.destroy();
        resolve(true);
      });
    }
  });
}

async function listenIfFree(port: number): Promise<Server | null> {
  if (await inUse(port, '127.0.0.1') || await inUse(port, '::1')) {
    return null;
  }

  const server = createServer((socket) => socket.destroy());

  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
        resolve(null);
      } else {
        reject(error);
      }
    });

    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function* freePorts(): AsyncGenerator<number, void> {
  for (let start = FIRST_PORT; start + BLOCK_SIZE <= FIRST_EPHEMERAL_PORT; start += BLOCK_SIZE) {
    const reservation = await listenIfFree(start);

    if (reservation === null) {
      continue;
    }

    reservation.unref();

    for (let port = start + 1; port < start + BLOCK_SIZE; port += 1) {
      const server = await listenIfFree(port);

      if (server !== null) {
        await new Promise((resolve) => server.close(resolve));

        yield port;
      }
    }
  }
}

const ports = freePorts();

export async function freePort(): Promise<number> {
  const next = await ports.next();

  if (next.done) {
    throw new Error(`no free test port left below ${FIRST_EPHEMERAL_PORT}`);
  }

  return next.value;
}
