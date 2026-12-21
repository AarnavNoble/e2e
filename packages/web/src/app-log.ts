
import type { BrowserContext, ConsoleMessage, Frame, Page } from 'playwright-core';
import type { EngineEvent, LogLevel, LogLocation } from '@e2e-dev/core/engine';
import type { BrowserName } from './browser-connection.ts';
import { installNetworkTrace, type NetworkTraceHandle } from './network.ts';

const CONSOLE_LEVELS: Readonly<Record<string, LogLevel>> = {
  error: 'error',
  assert: 'error',
  warning: 'warning',
  debug: 'debug',
  trace: 'debug',
  verbose: 'debug',
};

export interface PageScreen {
  readonly id: string;
  readonly first: boolean;
}

const HELD_LOG_LIMIT = 500;

const HELD_LOG_CHARS = 1_048_576;

type PageLogKind = 'pageError' | 'errorOrWarning' | 'infoOrDebug';

export function pageLogSize(event: Extract<EngineEvent, { type: 'console' | 'pageError' }>): { kind: PageLogKind; chars: number } {
  if (event.type === 'pageError') {
    const { error } = event;
    const details = error === undefined ? 0 : error.name.length + error.message.length + error.stack.length;
    return { kind: 'pageError', chars: (event.text?.length ?? 0) + details };
  }
  const kind = event.level === 'error' || event.level === 'warning' ? 'errorOrWarning' : 'infoOrDebug';
  return { kind, chars: event.text.length + (event.location?.url.length ?? 0) };
}

type DeliverLog = (screen: PageScreen | undefined) => void;

const NO_PLACE = new Set(['about:blank', 'about:srcdoc']);

export interface NavigationLog {
  readonly ownNavigation: (page: Page) => boolean;
  readonly testPage: () => Page | undefined;
  readonly leftOut: (page: Page) => boolean;
  readonly withScreen: (page: Page, kind: PageLogKind, chars: number, deliver: DeliverLog) => void;
}

export class PageLogTracker {
  private readonly screens = new WeakMap<Page, PageScreen>();
  private readonly held = new WeakMap<Page, { readonly kind: PageLogKind; readonly chars: number; readonly deliver: DeliverLog }[]>();
  private readonly foreign = new WeakSet<Page>();
  private readonly foreignTargets = new Set<string>();
  private readonly earlier = new WeakSet<Page>();
  private earlierTarget: string | undefined;
  private readonly unclaimed: (page: Page) => boolean;

  constructor(unclaimed: (page: Page) => boolean) {
    this.unclaimed = unclaimed;
  }

  withScreen(page: Page, kind: PageLogKind, chars: number, deliver: DeliverLog): void {
    if (this.earlier.has(page)) return;
    const held = this.held.get(page);
    if (held !== undefined) {
      held.push({ kind, chars, deliver });
      const same = held.filter((each) => each.kind === kind);
      let count = same.length;
      let total = same.reduce((sum, each) => sum + each.chars, 0);
      for (const oldest of same) {
        if (count === 1 || (count <= HELD_LOG_LIMIT && total <= HELD_LOG_CHARS)) break;
        held.splice(held.indexOf(oldest), 1);
        count -= 1;
        total -= oldest.chars;
      }

      return;
    }
    if (!this.foreign.has(page)) deliver(this.screens.get(page));
  }

  hold(page: Page): void {
    if (this.held.has(page) || this.screens.has(page) || this.foreign.has(page)) return;
    this.held.set(page, []);
    page.once('close', () => {
      if (this.unclaimed(page)) {
        this.foreign.add(page);
        this.held.delete(page);
        return;
      }

      this.release(page);
    });
  }

  assign(page: Page, screen: PageScreen): void {
    this.screens.set(page, screen);
    this.release(page);
  }

  release(page: Page): void {
    const held = this.held.get(page);
    if (held === undefined) return;
    this.held.delete(page);
    const screen = this.screens.get(page);
    for (const { deliver } of held) deliver(screen);
  }

  ignore(page: Page, targetId: string): void {
    this.foreign.add(page);
    this.held.delete(page);
    this.foreignTargets.add(targetId);
  }

  leaveOutUntilTaken(page: Page, targetId: string): void {
    this.earlier.add(page);
    this.earlierTarget = targetId;
  }

  isForeignTarget(targetId: string): boolean {
    return this.foreignTargets.has(targetId);
  }

  isLeftOut(page: Page): boolean {
    return this.foreign.has(page) || this.earlier.has(page);
  }

  isEarlierTarget(targetId: string): boolean {
    return targetId === this.earlierTarget;
  }

  isLeftOutUntilTaken(page: Page): boolean {
    return this.earlier.has(page);
  }

  take(page: Page): void {
    this.earlier.delete(page);
    this.earlierTarget = undefined;
    this.hold(page);
  }

  remap(from: Page, to: Page): void {
    const screen = this.screens.get(from);
    if (screen !== undefined) this.screens.set(to, screen);
  }

  reconnected(page: Page, targetId: string, unowned: boolean): void {
    if (this.foreignTargets.has(targetId)) {
      this.foreign.add(page);
    } else if (targetId === this.earlierTarget) {
      this.earlier.add(page);
    } else if (unowned) {
      this.foreign.add(page);
      this.foreignTargets.add(targetId);
    } else {
      this.release(page);
      return;
    }
    this.held.delete(page);
  }
}

const LOAD_ECHO = 'Failed to load resource:';

export function installAppLog(
  context: BrowserContext,
  emit: (event: EngineEvent) => void,
  navigation: NavigationLog,
  browserName: BrowserName,
  options: { readonly traced?: boolean } = {},
): NetworkTraceHandle {
  const report = (event: EngineEvent): void => {
    try {
      emit(event);
    } catch {
    }
  };
  const went = (line: string): void => report({ type: 'navigation', line });
  const reportFrom = (page: Page | null, event: Extract<EngineEvent, { type: 'console' | 'pageError' }>): void => {
    if (page === null) {
      report(event);
      return;
    }
    const { kind, chars } = pageLogSize(event);
    navigation.withScreen(page, kind, chars, (known) => {
      report(known === undefined ? event : { ...event, screenId: known.id, ...(known.first ? { firstScreen: true } : {}) });
    });
  };
  context.on('console', (message) => {
    const text = message.text();
    if (text.trim() === '' || (text.startsWith(LOAD_ECHO) && message.args().length === 0)) return;
    const location = consoleLocation(message);
    reportFrom(message.page(), {
      type: 'console',
      level: CONSOLE_LEVELS[message.type()] ?? 'info',
      text,
      ...(location === undefined ? {} : { location }),
    });
  });
  context.on('weberror', (webError) => {
    const { name, message, stack = '' } = webError.error();
    const page = webError.page();
    if (page !== null && navigation.leftOut(page)) {
      return;
    }

    const [line = ''] = stack.split('\n');
    if (name !== '' && line.startsWith(`${name}:`) && line[name.length + 1] !== ' ' && line.slice(name.length + 2) === message) {
      reportFrom(page, { type: 'pageError', error: { name: '', message: line, stack } });
      return;
    }

    reportFrom(page, { type: 'pageError', error: { name, message, stack } });
  });
  const network = installNetworkTrace(context, report, { traced: options.traced === true, browserName });
  const announced = new WeakMap<Page, string>();
  const unannounced = new WeakSet<Page>();
  const opened = (url: string): void => {
    const at = NO_PLACE.has(url) ? '' : ` at ${url}`;
    went(`the app opened a new tab${at}`);
  };
  const watch = (page: Page): void => {
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame() && unannounced.has(page)) {
        if (page.url() === '') return;
        unannounced.delete(page);
        opened(page.url());
        return;
      }
      if (frame === page.mainFrame() && announced.has(page)) {
        const at = announced.get(page);
        announced.delete(page);
        if (frame.url() === at) return;
      }
      const line = navigationLine(page, frame, page !== navigation.testPage(), navigation);
      if (line !== undefined) went(line);
    });
    page.on('popup', (tab) => {
      const url = tab.url();
      if (url === '') {
        unannounced.add(tab);
        return;
      }
      announced.set(tab, url);
      opened(url);
    });
  };
  for (const page of context.pages()) watch(page);
  context.on('page', watch);
  return network;
}

function navigationLine(page: Page, frame: Frame, background: boolean, navigation: NavigationLog): string | undefined {
  const url = frame.url();
  if (NO_PLACE.has(url) || url.startsWith('data:')) return undefined;
  if (frame === page.mainFrame()) {
    if (navigation.ownNavigation(page)) return undefined;
    return background ? `a background tab navigated to ${url}` : `navigated to ${url}`;
  }
  const name = frame.name();
  return `frame${name === '' ? '' : ` "${name}"`} loaded ${url}`;
}

function consoleLocation(message: ConsoleMessage): LogLocation | undefined {
  const { url, line, column } = message.location();
  if (url === '') return undefined;
  return { url, ...(line >= 0 ? { line: line + 1 } : {}), ...(column >= 0 ? { column: column + 1 } : {}) };
}
