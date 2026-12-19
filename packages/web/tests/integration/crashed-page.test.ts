/**
 * A tab whose renderer crashed, on Chromium over CDP: a navigation or a
 * reload recovers it, as it does in a browser.
 */

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { LocatorExpression } from '@e2e-dev/core/engine';
import { appAt, call, chromiumOf, driverOf, openHandle, startWorker, type AnyWorker, type Driver, type OpenedHandle } from '../helpers/harness.ts';

const PAGES: Readonly<Record<string, string>> = {
  '/analytics': '<!doctype html><title>Analytics</title><h1>Analytics</h1>',
  '/tickets': '<!doctype html><title>Tickets</title><h1>Tickets</h1>',
};

/** The page's heading named `name`. */
function heading(name: string): LocatorExpression {
  return {
    kind: 'query',
    query: { kind: 'role', value: { kind: 'string', value: 'heading', exact: true }, name: { kind: 'string', value: name, exact: true } },
  };
}

describe('a crashed tab', () => {
  let server: Server;
  let origin: string;
  let worker: AnyWorker;
  let opened: OpenedHandle;
  let browser: Driver;

  beforeAll(async () => {
    server = createServer((request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(PAGES[request.url ?? ''] ?? '<!doctype html>');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    ({ worker } = await startWorker({}, { app: appAt(`${origin}/`) }));
  });

  afterAll(async () => {
    try {
      await worker?.dispose({ signal: AbortSignal.timeout(10_000) });
    } finally {
      server?.closeAllConnections();
      await new Promise((resolve) => server?.close(resolve));
    }
  });

  afterEach(async () => {
    await opened?.close();
  });

  /** Opens a handle on `path`. */
  async function open(path: string): Promise<void> {
    opened = await openHandle(worker);
    browser = driverOf(opened.handle, [], { action: 5_000, test: 10_000 });
    await browser.shown.navigate(path);
  }

  /** Crashes the shown tab's renderer and waits until the engine heard of it. */
  async function crash(): Promise<void> {
    const page = chromiumOf(opened.handle).target(undefined).page;
    const crashed = new Promise<void>((resolve) => page.onCrash(resolve));
    // The renderer dies before it answers.
    void page.session.send('Page.crash').catch(() => undefined);
    await crashed;
  }

  it('recovers through a navigation and a reload', async () => {
    await open('/analytics');
    await crash();
    await browser.shown.navigate('/tickets');
    expect(await opened.handle.locate(heading('Tickets'), call())).toHaveLength(1);

    await crash();
    await browser.shown.reload();
    expect(await opened.handle.locate(heading('Tickets'), call())).toHaveLength(1);
  });
});
