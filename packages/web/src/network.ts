
import type { BrowserContext, Page, Request, Response } from 'playwright-core';
import type { EngineEvent } from '@e2e-dev/core/engine';
import type { WebRequest } from './browser.ts';
import type { BrowserName } from './browser-connection.ts';
import {
  BODY_READ_TIMEOUT_MS,
  createNetworkTrace,
  declaredContentLength,
  isTextLikeMediaType,
  mediaTypeOf,
  raceTimeout,
  type BodyRead,
  type RequestTiming,
} from './network-trace.ts';
import type { BodyCapture, RequestTrackerHub, TrackedResponseSource } from './request-tracker.ts';
import { message as causeMessage } from './support.ts';

export function webRequest(request: Request): WebRequest {
  const postData = request.postData();
  return {
    url: request.url(),
    method: request.method(),
    headers: request.headers(),
    ...(postData === null ? {} : { postData }),
  };
}

function timingOf(request: Request, observedStartMs: number | undefined, failed: boolean): RequestTiming {
  const timing = request.timing();
  const hasTimingStart = Number.isFinite(timing.startTime) && timing.startTime > 0;
  const startMs = observedStartMs ?? (hasTimingStart ? timing.startTime : undefined);
  if (startMs === undefined) return { startedAt: new Date().toISOString(), durationMs: 0 };
  return { startedAt: new Date(startMs).toISOString(), durationMs: Math.max(0, Math.round(elapsedMs(timing, hasTimingStart, startMs, failed))) };
}

function elapsedMs(timing: ReturnType<Request['timing']>, hasTimingStart: boolean, startMs: number, failed: boolean): number {
  if (failed) {
    if (hasTimingStart && timing.responseEnd >= 0 && timing.responseEnd > timing.responseStart) return timing.responseEnd;
    return Date.now() - startMs;
  }
  if (hasTimingStart && timing.responseEnd >= 0) return timing.responseEnd;
  if (hasTimingStart && timing.responseStart >= 0) return timing.responseStart;
  return Date.now() - startMs;
}

function startBoundedBodyRead(response: Response, maxBytes: number, declaredBytes: number | undefined, browserName: BrowserName): BodyRead {
  const pendingIpc: Promise<unknown>[] = [];
  const track = <T>(promise: Promise<T>): Promise<T | undefined> => {
    const safe = promise.catch(() => undefined);
    pendingIpc.push(safe);
    return safe;
  };
  const result = (async () => {
    const deadlineMs = Date.now() + BODY_READ_TIMEOUT_MS;
    let wireBytes = declaredBytes;
    if (declaredBytes === undefined) {
      const sizes = await raceTimeout(track(response.request().sizes()), deadlineMs);
      if (sizes === undefined || sizes.responseBodySize < 0) return { bytes: undefined, wireBytes: undefined };
      wireBytes = sizes.responseBodySize > 0 ? sizes.responseBodySize : undefined;
      if (sizes.responseBodySize === 0 || sizes.responseBodySize > maxBytes) {
        return { bytes: undefined, wireBytes };
      }
    }
    const bytes = await raceTimeout(track(response.body()), deadlineMs);
    if (bytes === undefined || bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
      return { bytes: undefined, wireBytes };
    }
    return {
      bytes,
      wireBytes: browserName === 'firefox' ? bytes.byteLength : (wireBytes ?? bytes.byteLength),
      ...(browserName === 'firefox' ? {} : { charset: 'utf-8' }),
    };
  })();
  const settled = result.then(() => Promise.allSettled(pendingIpc)).then(() => undefined);
  return { result, settled };
}

export interface NetworkTraceHandle {
  flush(signal: AbortSignal): Promise<void>;
}

export function installNetworkTrace(
  context: BrowserContext,
  report: (event: EngineEvent) => void,
  options: { readonly traced: boolean; readonly browserName: BrowserName },
): NetworkTraceHandle {
  const requestStartMs = new WeakMap<Request, number>();
  const failed = new WeakSet<Request>();
  const trace = createNetworkTrace<Request>((event) => report(event), options, (request) => timingOf(request, requestStartMs.get(request), failed.has(request)));

  context.on('request', (request) => {
    requestStartMs.set(request, Date.now());
  });
  context.on('requestfailed', (request) => {
    failed.add(request);
    trace.failed(request, request.failure()?.errorText ?? 'failed', { method: request.method(), url: request.url(), resourceType: request.resourceType() });
  });
  context.on('requestfinished', (request) => trace.finished(request));
  context.on('response', (response) => {
    const request = response.request();
    trace.response(request, {
      method: request.method(),
      url: response.url(),
      status: response.status(),
      statusText: response.statusText(),
      resourceType: request.resourceType(),
      headers: response.headers(),
      readBody: (maxBytes, declaredBytes) => startBoundedBodyRead(response, maxBytes, declaredBytes, options.browserName),
    });
  });

  return { flush: (signal) => trace.flush(signal) };
}

class TransferFailure {
  private failure: string | undefined;
  private readonly waiters = new Set<(failure: string) => void>();

  fail(failure: string): void {
    this.failure = failure;
    for (const wake of this.waiters) wake(failure);
    this.waiters.clear();
  }

  async during<T>(read: (failed: Promise<string>) => Promise<T>): Promise<T> {
    if (this.failure !== undefined) return read(Promise.resolve(this.failure));
    let wake!: (failure: string) => void;
    const failed = new Promise<string>((resolve) => { wake = resolve; });
    this.waiters.add(wake);
    try {
      return await read(failed);
    } finally {
      this.waiters.delete(wake);
    }
  }
}

function waitTransfer(response: Response, failed: Promise<string>, deadlineMs: number): Promise<string | null | undefined> {
  return raceTimeout(
    Promise.race<string | null | undefined>([
      response.finished().then(
        (error) => (error instanceof Error ? response.request().failure()?.errorText : null),
        () => response.request().failure()?.errorText,
      ),
      failed,
    ]),
    deadlineMs,
  );
}

function trackedResponse(response: Response, failure: TransferFailure, startMs: number | undefined): TrackedResponseSource {
  const request = response.request();
  const headers = response.headers();
  const read = (): Promise<Buffer> =>
    response.body().catch((cause: unknown) => {
      throw new Error(request.failure()?.errorText ?? causeMessage(cause));
    });
  const capture = (maxBytes: number, deadlineMs: number): Promise<BodyCapture> => failure.during(async (failed) => {
    if (declaredContentLength(headers['content-length']) === undefined && !isTextLikeMediaType(mediaTypeOf(headers['content-type']))) {
      const transfer = await waitTransfer(response, failed, deadlineMs);
      if (typeof transfer === 'string') return { failure: transfer };
      if (transfer !== null) return {};
      const sizes = await raceTimeout(request.sizes(), deadlineMs);
      if (sizes === undefined || sizes.responseBodySize < 0 || sizes.responseBodySize > maxBytes) return {};
    }
    const outcome = await raceTimeout(
      Promise.race([
        read().then((bytes): BodyCapture => ({ bytes }), (cause: unknown): BodyCapture => ({ failure: causeMessage(cause) })),
        failed.then((text): BodyCapture => ({ failure: text })),
      ]),
      deadlineMs,
    );
    if (outcome?.bytes === undefined) return outcome?.failure === undefined ? {} : { failure: outcome.failure };
    return outcome.bytes.byteLength > maxBytes ? {} : outcome;
  });
  return {
    url: response.url(),
    status: response.status(),
    statusText: response.statusText(),
    headers,
    durationMs: timingOf(request, startMs, false).durationMs,
    capture,
    read,
  };
}

function pageOf(request: Request): Page | undefined {
  try {
    return request.frame().page();
  } catch {
    return undefined;
  }
}

const CLOSED_BEFORE_RESPONSE = 'the tab closed before the response arrived';

export function feedTrackedRequests(context: BrowserContext, hub: RequestTrackerHub, leftOut: (page: Page) => boolean): void {
  const requestStartMs = new WeakMap<Request, number>();
  const views = new WeakMap<Request, WebRequest>();
  const failures = new WeakMap<Request, TransferFailure>();
  const awaitingHeaders = new Map<Request, Page | undefined>();
  const watchedPages = new WeakSet<Page>();

  const refresh = (request: Request): void => {
    const view = views.get(request);
    if (view !== undefined) Object.assign(view, webRequest(request));
  };
  const fail = (request: Request, errorText: string): void => {
    awaitingHeaders.delete(request);
    refresh(request);
    hub.failed(request, errorText, timingOf(request, requestStartMs.get(request), true).durationMs);
  };
  const abandon = (page: Page | undefined): void => {
    for (const [request, owner] of Array.from(awaitingHeaders)) {
      if (page === undefined || owner === page) fail(request, CLOSED_BEFORE_RESPONSE);
    }
  };

  context.on('request', (request) => {
    if (!hub.active || request.serviceWorker() !== null) return;
    const page = pageOf(request);
    if (page !== undefined && leftOut(page)) return;
    const startMs = Date.now();
    requestStartMs.set(request, startMs);
    awaitingHeaders.set(request, page);
    if (page !== undefined && !watchedPages.has(page)) {
      watchedPages.add(page);
      page.once('close', () => abandon(page));
    }
    const view = webRequest(request);
    views.set(request, view);
    hub.request(request, { request: view, resourceType: request.resourceType(), startedAt: timingOf(request, startMs, false).startedAt });
  });
  context.on('response', (response) => {
    const request = response.request();
    awaitingHeaders.delete(request);
    if (!hub.active) return;
    refresh(request);
    const failure = new TransferFailure();
    failures.set(request, failure);
    hub.response(request, trackedResponse(response, failure, requestStartMs.get(request)));
  });
  context.on('requestfailed', (request) => {
    const errorText = request.failure()?.errorText ?? 'failed';
    failures.get(request)?.fail(errorText);
    failures.delete(request);
    fail(request, errorText);
  });
  context.on('close', () => abandon(undefined));
}
