
import type { BrowserContext, Request, Response } from 'playwright-core';
import type { EngineEvent } from '@e2e-dev/core/engine';
import type { BrowserName } from './browser-connection.ts';
import { BODY_READ_TIMEOUT_MS, createNetworkTrace, raceTimeout, type BodyRead, type RequestTiming } from './network-trace.ts';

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
