import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { BlockList, isIPv4, isIPv6, type AddressInfo } from 'node:net';
import { ConfigurationError } from 'e2e/engine';

const DEFAULT_WEBDRIVER_ENDPOINT = 'https://hub-cloud.browserstack.com/wd/hub/';

const REQUEST_HOP_HEADERS: ReadonlySet<string> = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'keep-alive',
  'upgrade',
]);

const RESPONSE_HOP_HEADERS: ReadonlySet<string> = new Set([
  'connection',
  'transfer-encoding',
  'keep-alive',
  'content-encoding',
  'content-length',
]);

const LOOPBACK_IPV4 = new BlockList();
LOOPBACK_IPV4.addSubnet('127.0.0.0', 8, 'ipv4');
LOOPBACK_IPV4.addAddress('::1', 'ipv6');
LOOPBACK_IPV4.addSubnet('::ffff:127.0.0.0', 104, 'ipv6');

export interface LocalProxyOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly localIdentifier?: string | undefined;
}

export interface LocalProxy {
  readonly url: string;
  close(): Promise<void>;
}

export async function startLocalProxy({ env, localIdentifier }: LocalProxyOptions): Promise<LocalProxy> {
  const upstream = resolveUpstreamEndpoint(env);
  const inflight = new Set<AbortController>();
  const server = createServer((req, res) => {
    void handleRequest(req, res, upstream, localIdentifier, inflight);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  server.unref();

  const address = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${address.port}/`;
  let closing: Promise<void> | undefined;

  return {
    url,
    close(): Promise<void> {
      closing ??= new Promise<void>((resolve) => {
        for (const controller of inflight) controller.abort();
        inflight.clear();
        server.close(() => resolve());
        server.closeAllConnections();
      });
      return closing;
    },
  };
}

function resolveUpstreamEndpoint(env: Readonly<Record<string, string | undefined>>): URL {
  const raw = env['BROWSERSTACK_WEBDRIVER_ENDPOINT']?.trim();
  const value = raw === undefined || raw === '' ? DEFAULT_WEBDRIVER_ENDPOINT : raw;
  if (!URL.canParse(value)) {
    throw new ConfigurationError('INVALID_CONFIG', 'BROWSERSTACK_WEBDRIVER_ENDPOINT is not an http(s) URL');
  }
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ConfigurationError('INVALID_CONFIG', 'BROWSERSTACK_WEBDRIVER_ENDPOINT is not an http(s) URL');
  }
  if (url.protocol === 'http:' && !isLoopbackHost(url.hostname) && env['AGENT_DEVICE_ALLOW_INSECURE_TRANSPORT'] !== '1') {
    throw new ConfigurationError(
      'INVALID_CONFIG',
      `BROWSERSTACK_WEBDRIVER_ENDPOINT refuses cleartext http to ${url.origin}; use https, a loopback address, or set AGENT_DEVICE_ALLOW_INSECURE_TRANSPORT=1`,
    );
  }
  if (!url.pathname.endsWith('/')) url.pathname = `${url.pathname}/`;
  return url;
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[(.*)\]$/, '$1');
  if (normalized === 'localhost') return true;
  if (isIPv4(normalized)) return LOOPBACK_IPV4.check(normalized, 'ipv4');
  if (isIPv6(normalized)) return LOOPBACK_IPV4.check(normalized, 'ipv6');
  return false;
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  upstream: URL,
  localIdentifier: string | undefined,
  inflight: Set<AbortController>,
): Promise<void> {
  const controller = new AbortController();
  inflight.add(controller);
  const abortOnClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.once('aborted', abortOnClose);
  res.once('close', abortOnClose);

  try {
    const rawUrl = req.url ?? '/';
    const parsed = new URL(rawUrl, 'http://127.0.0.1');
    const relative = `${parsed.pathname.replace(/^\/+/, '')}${parsed.search}`;
    const target = new URL(relative, upstream);
    if (target.origin !== upstream.origin || !target.pathname.startsWith(upstream.pathname)) {
      throw new Error('request target is outside the BrowserStack endpoint');
    }
    const method = req.method ?? 'GET';
    const rawBody = await readBody(req);
    const body = method === 'POST' && parsed.pathname === '/session' ? injectLocalCapabilities(rawBody, localIdentifier) : rawBody;

    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value === undefined || REQUEST_HOP_HEADERS.has(name.toLowerCase())) continue;
      if (Array.isArray(value)) {
        for (const entry of value) headers.append(name, entry);
      } else {
        headers.set(name, value);
      }
    }

    const init: RequestInit = {
      method,
      headers,
      redirect: 'manual',
      signal: controller.signal,
    };
    if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
      init.body = new Uint8Array(body);
    }

    const response = await fetch(target, init);
    const responseBody = Buffer.from(await response.arrayBuffer());
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      if (!RESPONSE_HOP_HEADERS.has(key.toLowerCase())) responseHeaders[key] = value;
    });
    responseHeaders['content-length'] = String(responseBody.byteLength);
    res.writeHead(response.status, responseHeaders);
    res.end(responseBody);
  } catch (error) {
    if (controller.signal.aborted || res.writableEnded) return;
    const payload = Buffer.from(
      JSON.stringify({
        value: {
          error: 'unknown error',
          message: error instanceof Error ? error.message : String(error),
        },
      }),
    );
    if (!res.headersSent) {
      res.writeHead(502, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': String(payload.byteLength),
      });
    }
    res.end(payload);
  } finally {
    inflight.delete(controller);
    req.off('aborted', abortOnClose);
    res.off('close', abortOnClose);
  }
}

async function readBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return chunks.length === 0 ? undefined : Buffer.concat(chunks);
}

function injectLocalCapabilities(body: Buffer | undefined, localIdentifier: string | undefined): Buffer | undefined {
  if (body === undefined || body.byteLength === 0) return body;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.toString('utf8'));
  } catch {
    return body;
  }
  if (!isRecord(parsed) || !isRecord(parsed['capabilities'])) return body;
  const capabilities = parsed['capabilities'];
  const alwaysMatch = isRecord(capabilities['alwaysMatch']) ? { ...capabilities['alwaysMatch'] } : {};
  const existingOptions = isRecord(alwaysMatch['bstack:options']) ? alwaysMatch['bstack:options'] : {};
  const nextOptions: Record<string, unknown> = {
    ...existingOptions,
    local: true,
    ...(localIdentifier === undefined ? {} : { localIdentifier }),
  };
  alwaysMatch['bstack:options'] = nextOptions;
  return Buffer.from(
    JSON.stringify({
      ...parsed,
      capabilities: {
        ...capabilities,
        alwaysMatch,
      },
    }),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
