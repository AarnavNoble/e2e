/** Touchscreen emulation through the public `launch(web({ touchscreen }))` API, in Chromium. */
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launch, prepare, type Context, type PreparedEngine } from '@e2e-dev/core';
import type { StepExecutor } from '@e2e-dev/core/agent';
import type { LocatorAction, SemanticNode } from '@e2e-dev/core/engine';
import { web } from '../../src/engine-entry.ts';
import { call, openHandle, startWorker, testPage } from '../helpers/harness.ts';

const LISTEN = `<script>
  window.events = [];
  window.touchPoints = [];
  window.clickDetails = [];
  window.mousePoints = [];
  document.addEventListener('mousemove', (event) => {
    window.mousePoints.push([Math.round(event.clientX), Math.round(event.clientY)]);
  });
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'click', 'dblclick']) {
    document.addEventListener(type, (event) => {
      window.events.push(event.shiftKey ? type + '+shift' : type);
      if (type === 'click') window.clickDetails.push(event.detail);
      if (type === 'touchstart' && event.touches[0]) {
        window.touchPoints.push([Math.round(event.touches[0].clientX), Math.round(event.touches[0].clientY)]);
      }
    });
  }
</script>`;

const ROUTES: Record<string, string> = {
  '/': `<!doctype html><style>body{margin:0}</style><button style="border:0;width:200px;height:100px">Go</button>${LISTEN}`,
  '/aria-disabled': `<!doctype html><button aria-disabled="true" style="width:120px;height:60px">Direct</button>${LISTEN}`,
  '/iframe-child': `<!doctype html><style>body{margin:0}</style><button style="position:fixed;left:100px;top:60px;width:60px;height:30px">Inside</button>${LISTEN}`,
  '/iframe-blocked': `<!doctype html><style>body{margin:0}</style><iframe src="/iframe-child" style="border:0;width:200px;height:120px"></iframe><div style="position:fixed;inset:0;background:rgba(0,0,0,0.5)">Overlay</div>`,
  '/frame-sliding': `<!doctype html><style>body{margin:0}@keyframes slide{from{transform:translateX(0)}to{transform:translateX(400px)}}iframe{display:block;border:0;width:120px;height:60px;animation:slide 2s linear infinite}</style><script>window.heard = []</script><iframe srcdoc="<style>body{margin:0}</style><button style='width:120px;height:60px;border:0' onclick='parent.heard.push(1)'>Inside</button>"></iframe>`,
  '/frame-slid': `<!doctype html><style>body{margin:0}@keyframes slide{from{transform:translateX(0)}to{transform:translateX(400px)}}iframe{display:block;border:0;width:120px;height:60px;animation:slide 700ms linear forwards}</style><script>window.heard = []</script><iframe srcdoc="<style>body{margin:0}</style><button style='width:120px;height:60px;border:0' onclick='parent.heard.push(1)'>Inside</button>"></iframe>`,
  '/rerender': `<!doctype html><div id="host"><button aria-label="Like" style="width:120px;height:60px">Like</button></div><script>
    window.clicks = 0;
    document.getElementById('host').addEventListener('click', () => {
      window.clicks += 1;
      document.getElementById('host').innerHTML = '<button aria-label="Like" style="width:120px;height:60px">Liked ' + window.clicks + '</button>';
    });
  </script>`,
  '/moving': `<!doctype html><style>body{margin:0}</style><button id="b" style="position:fixed;left:0;top:0;width:80px;height:40px">Move</button>${LISTEN}<script>
    document.getElementById('b').addEventListener('touchstart', () => {
      document.getElementById('b').style.left = '300px';
    });
  </script>`,
  '/blocking-touch': `<!doctype html><style>body{margin:0}button{display:block;width:200px;height:100px;border:0}</style><script>window.heard = []</script><button ontouchstart="if (!window.blocked) { window.blocked = true; const end = Date.now() + 1500; while (Date.now() < end); }">Block</button><button onclick="heard.push('Other')" ontouchcancel="heard.push('cancelled')">Other</button>`,
  // Once armed, a pointer that enters Go moves it away, so a click that presses Go without moving there first misses the move.
  '/hover-moves': `<!doctype html><style>body{margin:0}button{position:fixed;top:0;width:120px;height:60px;border:0}</style><button id="go" style="left:0">Go</button><button id="other" style="left:300px">Other</button><script>
    window.hits = [];
    const go = document.getElementById('go');
    go.addEventListener('mouseenter', () => { if (window.armed) go.style.left = '600px'; });
    for (const id of ['go', 'other']) document.getElementById(id).addEventListener('click', () => window.hits.push(id));
  </script>`,
  '/nav': '<a href="/slow">Next</a>',
  '/slow': '<h1>Next</h1>',
  '/paragraph': `<!doctype html><p style="font-size:20px">The quick brown fox jumps over the lazy dog.</p>`,
  '/agent': `<!doctype html><style>body{margin:0;height:5000px}</style><button style="width:200px;height:100px">Go</button><script>
    window.heard = [];
    for (const type of ['pointerdown', 'touchstart', 'wheel']) {
      document.addEventListener(type, (event) => window.heard.push(event instanceof PointerEvent ? type + ':' + event.pointerType : type), { capture: true, passive: true });
    }
  </script>`,
  '/popup-opener': `<!doctype html><button onclick="window.open('/popup-close', '_blank')">Open</button>`,
  '/popup-close': `<!doctype html><button onclick="window.close()">CloseClick</button><button onpointerdown="window.close()">CloseDown</button>`,
  '/shift-moves': `<!doctype html><style>body{margin:0}</style><button id="other" style="position:fixed;left:20px;top:20px;width:120px;height:60px">Other</button><button id="go" style="position:fixed;left:20px;top:20px;width:120px;height:60px">Go</button><script>
    window.hits = [];
    document.addEventListener('keydown', (e) => { if (e.key === 'Shift') document.getElementById('go').style.left = '220px'; });
    for (const id of ['go', 'other']) {
      document.getElementById(id).addEventListener('click', (e) => {
        window.hits.push(id + (e.ctrlKey ? '+ctrl' : '') + (e.shiftKey ? '+shift' : ''));
      });
    }
  </script>`,
  '/held-keys': `<!doctype html><style>body{margin:0}</style><button style="border:0;width:200px;height:100px">Go</button><script>
    window.seen = [];
    for (const type of ['keydown', 'keyup', 'touchstart', 'touchend', 'pointerdown', 'click']) {
      document.addEventListener(type, (event) => {
        window.seen.push(type + (type.startsWith('key') ? ':' + event.key : '') + (event.shiftKey ? '+shift' : '') + (event.altKey ? '+alt' : ''));
      }, true);
    }
  </script>`,
};

/** The first node of an observed tree with `name`. */
function named(tree: SemanticNode, name: string): SemanticNode | undefined {
  if (tree.name === name) return tree;
  for (const child of tree.children ?? []) {
    const found = named(child, name);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** A scripted agent step that taps the button named Go. */
const TAP_GO: StepExecutor = {
  name: 'tap-go',
  async runStep(context) {
    const screen = await context.observe();
    const id = /#(\S+) button "Go"/u.exec(screen.text)?.[1];
    if (id === undefined) return { status: 'failed', summary: 'no Go button on the screen', errorCode: 'STEP_NO_CONCLUSION' };
    await context.actions.tap({ id });
    return { status: 'passed', summary: 'tapped Go' };
  },
};

describe('web({ touchscreen })', () => {
  const server = createServer((request, response) => {
    void (async () => {
      const pathname = (request.url ?? '/').split('?')[0] ?? '/';
      // A slow page, so a tap that returned before its navigation ended would read the old one.
      if (pathname === '/slow') await sleep(400);
      const html = ROUTES[pathname];
      response.writeHead(html === undefined ? 404 : 200, { 'content-type': 'text/html' });
      response.end(html ?? 'not found');
    })();
  });

  let url = '';
  let touchHost: PreparedEngine<ReturnType<typeof web>>;
  let defaultHost: PreparedEngine<ReturnType<typeof web>>;

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server has no port');
    url = `http://127.0.0.1:${address.port}`;
    touchHost = prepare(web({ touchscreen: true }), { app: { url }, agents: { default: { executor: TAP_GO } } });
    defaultHost = prepare(web(), { app: { url } });
  }, 60_000);

  afterAll(async () => {
    await touchHost?.dispose();
    await defaultHost?.dispose();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function runTouch(
    route: string,
    act: (session: Context<ReturnType<typeof web>>) => Promise<void>,
  ): Promise<string[]> {
    await using session = await launch(touchHost);
    await session.screen.navigate(route);
    await act(session);
    return await session.screen.evaluate<string[]>('window.events');
  }

  it('taps a node with touch events followed by click', async () => {
    const events = await runTouch('/', async ({ screen }) => {
      await screen.getByRole('button', 'Go').tap();
    });
    expect(events).toEqual(['touchstart', 'touchend', 'click']);
  });

  it('holds the requested modifiers for touch taps and multi-taps, and releases them after', async () => {
    const events = await runTouch('/', async ({ screen }) => {
      await screen.getByRole('button', 'Go').tap({ modifiers: ['Shift'] });
      await screen.getByRole('button', 'Go').doubleTap({ modifiers: ['Shift'] });
      await screen.tapAt({ x: 50, y: 30 });
    });
    expect(events.filter((e) => e === 'touchstart+shift')).toHaveLength(3);
    expect(events.filter((e) => e === 'click+shift')).toHaveLength(3);
    expect(events.slice(-3)).toEqual(['touchstart', 'touchend', 'click']);
  });

  it('taps a viewport point and a locator position at the requested coordinates', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/');
    await session.screen.tapAt({ x: 50, y: 30 });
    await session.screen.getByRole('button', 'Go').tap({ position: { x: 12, y: 18 } });
    expect(await session.screen.evaluate<string[]>('window.events')).toEqual([
      'touchstart', 'touchend', 'click',
      'touchstart', 'touchend', 'click',
    ]);
    expect(await session.screen.evaluate<[number, number][]>('window.touchPoints')).toEqual([[50, 30], [12, 18]]);
  });

  it('keeps emulating touch after context.storage.clear()', async () => {
    const events = await runTouch('/', async ({ storage, screen }) => {
      await storage.clear();
      await screen.navigate('/');
      await screen.getByRole('button', 'Go').tap();
    });
    expect(events).toEqual(['touchstart', 'touchend', 'click']);
  });

  it('sends repeated touch taps and dblclick for doubleTap(), tap({ count }), and screen.doubleTapAt() with accurate click details', async () => {
    {
      await using session = await launch(touchHost);
      await session.screen.navigate('/');
      await session.screen.getByRole('button', 'Go').doubleTap();
      const doubleEvents = await session.screen.evaluate<string[]>('window.events');
      expect(doubleEvents).toContain('dblclick');
      expect(doubleEvents.filter((e) => e === 'touchstart')).toHaveLength(2);
      expect(doubleEvents.filter((e) => e === 'touchend')).toHaveLength(2);
      expect(await session.screen.evaluate<number[]>('window.clickDetails')).toEqual([1, 2]);
    }

    const tripleEvents = await runTouch('/', async ({ screen }) => {
      await screen.getByRole('button', 'Go').tap({ count: 3 });
    });
    expect(tripleEvents.filter((e) => e === 'touchstart')).toHaveLength(3);
    expect(tripleEvents.filter((e) => e === 'touchend')).toHaveLength(3);

    const pointEvents = await runTouch('/', async ({ screen }) => {
      await screen.doubleTapAt({ x: 50, y: 30 });
    });
    expect(pointEvents).toContain('dblclick');
    expect(pointEvents.filter((e) => e === 'touchstart')).toHaveLength(2);
  });

  it('waits for an element and its frame as a click does: refuses a disabled element, a covered frame, and a frame that never stops moving', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/aria-disabled');
    await expect(session.screen.getByRole('button', 'Direct').tap({ timeout: 1_500 })).rejects.toMatchObject({
      code: 'ACTION_FAILED',
      message: expect.stringContaining('is disabled'),
    });
    expect(await session.screen.evaluate<string[]>('window.events')).toEqual([]);

    await session.screen.navigate('/iframe-blocked');
    await expect(session.screen.frameLocator('iframe').getByRole('button', 'Inside').tap({ timeout: 800 })).rejects.toMatchObject({
      code: 'ACTION_FAILED',
      message: expect.stringContaining('something covers the frame'),
    });
    expect(await session.screen.evaluate<string[]>('document.querySelector("iframe").contentWindow.events')).toEqual([]);

    await session.screen.navigate('/frame-slid');
    await session.screen.frameLocator('iframe').getByRole('button', 'Inside').tap();
    expect(await session.screen.evaluate('window.heard')).toEqual([1]);

    await session.screen.navigate('/frame-sliding');
    await expect(session.screen.frameLocator('iframe').getByRole('button', 'Inside').tap({ timeout: 800 })).rejects.toMatchObject({
      code: 'ACTION_FAILED',
      message: expect.stringContaining('still moving'),
    });
    expect(await session.screen.evaluate('window.heard')).toEqual([]);
  });

  it('does not retry or chase a control that re-renders or moves during doubleTap / multiTap', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/rerender');
    await session.screen.getByLabel('Like').doubleTap();
    expect(await session.screen.evaluate<number>('window.clicks')).toBe(2);

    await session.screen.navigate('/moving');
    await session.screen.getByRole('button', 'Move').tap({ count: 3 });
    expect(await session.screen.evaluate<[number, number][]>('window.touchPoints')).toEqual([[40, 20], [40, 20], [40, 20]]);
  });

  it('lifts the finger of a tap whose touch the page holds past its timeout before a later tap, so the later tap lands', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/blocking-touch');
    await expect(session.screen.getByRole('button', 'Block').tap({ timeout: 500 })).rejects.toThrow();
    await session.screen.tapAt({ x: 100, y: 150 });
    expect(await session.screen.evaluate('window.heard')).toEqual(['Other']);
  });

  it('taps a point with a timeout of a tenth of a second', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/blocking-touch');
    await session.screen.tapAt({ x: 100, y: 150 }, { timeout: 100 });
    expect(await session.screen.evaluate('window.heard')).toEqual(['Other']);
  });

  it('keeps click(), dblclick(), hover(), and secondaryTap() on the mouse, with no touch events', async () => {
    const clickEvents = await runTouch('/', async ({ screen }) => {
      await screen.getByRole('button', 'Go').click();
    });
    expect(clickEvents).toEqual(['click']);

    const dblclickEvents = await runTouch('/', async ({ screen }) => {
      await screen.getByRole('button', 'Go').dblclick();
    });
    expect(dblclickEvents).toEqual(['click', 'click', 'dblclick']);

    await using session = await launch(touchHost);
    await session.screen.navigate('/');
    const go = session.screen.getByRole('button', 'Go');
    await go.hover();
    expect(await session.screen.evaluate<number>('window.mousePoints.length')).toBeGreaterThan(0);
    await session.screen.evaluate('(window.menus = [], document.addEventListener("contextmenu", (event) => { event.preventDefault(); window.menus.push(event.button); }))');
    await go.secondaryTap();
    expect(await session.screen.evaluate('window.menus')).toEqual([2]);
    expect(await session.screen.evaluate('window.events')).toEqual([]);
  });

  it('moves the mouse back onto an element it hovered before a touch tap elsewhere, before it clicks it', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/hover-moves');
    await session.screen.getByRole('button', 'Go').hover();
    await session.screen.getByRole('button', 'Other').tap();
    await session.screen.evaluate('window.armed = true');
    await session.screen.getByRole('button', 'Go').click();
    expect(await session.screen.evaluate<string[]>('window.hits')).toEqual(['other', 'go']);
    expect(await session.screen.evaluate<string>('document.getElementById("go").style.left')).toBe('600px');
  });

  it('treats touch taps that close their own popup tab as succeeded, at whatever point the tab closes', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/popup-opener');
    const gestures: ((popup: Awaited<ReturnType<typeof session.waitForScreen>>) => Promise<void>)[] = [
      (popup) => popup.getByRole('button', 'CloseClick').tap(),
      (popup) => popup.getByRole('button', 'CloseDown').doubleTap(),
      (popup) => popup.getByRole('button', 'CloseDown').tap({ count: 3 }),
    ];
    for (const gesture of gestures) {
      const popup = await session.waitForScreen(() => session.screen.getByRole('button', 'Open').tap());
      await gesture(popup);
    }
  });

  it('presses the modifiers before it finds where to tap', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/shift-moves');
    await session.screen.getByRole('button', 'Go').doubleTap({ modifiers: ['Shift'] });
    expect(await session.screen.evaluate<string[]>('window.hits')).toEqual(['go+shift', 'go+shift']);
  });

  it('leaves a key the test holds down when a tap asks for it too, temporarily replaces other held modifiers, and restores them afterward', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/held-keys');
    await session.screen.keyboard.down('Shift');
    await session.screen.getByRole('button', 'Go').tap({ modifiers: ['Shift'] });
    await session.screen.getByRole('button', 'Go').tap({ modifiers: ['Shift', 'Alt'] });
    await session.screen.getByRole('button', 'Go').tap({ modifiers: ['Alt'] });
    await session.screen.getByRole('button', 'Go').click();
    await session.screen.keyboard.up('Shift');
    const seen = await session.screen.evaluate<string[]>('window.seen');
    expect(seen.filter((event) => event.startsWith('key'))).toEqual([
      'keydown:Shift+shift',
      'keydown:Alt+shift+alt', 'keyup:Alt+shift',
      'keyup:Shift', 'keydown:Alt+alt', 'keyup:Alt', 'keydown:Shift+shift',
      'keyup:Shift',
    ]);
    expect(seen.filter((event) => event.startsWith('click'))).toEqual(['click+shift', 'click+shift+alt', 'click+alt', 'click+shift']);
  });

  it('follows a link a touch tap opens, so the next step reads the new page', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/nav');
    await session.screen.getByRole('link', 'Next').tap();
    expect(await session.screen.url()).toBe(`${url}/slow`);
    expect(await session.screen.getByRole('heading', 'Next').textContent()).toBe('Next');
  });

  it('selects no text with a triple tap, where a triple click selects the paragraph', async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/paragraph');
    const paragraph = session.screen.getByText('The quick brown fox jumps over the lazy dog.');
    await paragraph.tap({ count: 3 });
    expect(await session.screen.evaluate<string>('getSelection().toString()')).toBe('');
    await paragraph.click({ count: 3 });
    expect((await session.screen.evaluate<string>('getSelection().toString()')).trim()).toBe('The quick brown fox jumps over the lazy dog.');
  });

  it("sends the agent's tap to the page as a touch", async () => {
    await using session = await launch(touchHost);
    await session.screen.navigate('/agent');
    await session.agent.act('tap Go');
    expect(await session.screen.evaluate<string[]>('window.heard')).toEqual(['pointerdown:touch', 'touchstart']);
  });

  it('reports a touch screen and touch media queries to the page, including after a full-page screenshot', async () => {
    const hosts: [typeof touchHost, boolean][] = [[touchHost, true], [defaultHost, false]];
    for (const [host, expected] of hosts) {
      await using session = await launch(host);
      await session.screen.navigate('/');
      const read = () => session.screen.evaluate<{ maxTouchPoints: boolean; onTouchStart: boolean; coarse: boolean; noHover: boolean }>(
        `({ maxTouchPoints: navigator.maxTouchPoints > 0, onTouchStart: 'ontouchstart' in window, coarse: matchMedia('(pointer: coarse)').matches, noHover: matchMedia('(hover: none)').matches })`,
      );
      expect(await read()).toEqual({ maxTouchPoints: expected, onTouchStart: expected, coarse: expected, noHover: expected });
      if (expected) {
        // Taller than the 720 px viewport, so the screenshot captures beyond it.
        await session.screen.evaluate(`document.body.style.height = '2000px'`);
        await session.screen.screenshot({ fullPage: true });
        expect(await read()).toEqual({ maxTouchPoints: true, onTouchStart: true, coarse: true, noHover: true });
        await session.screen.getByRole('button', 'Go').tap();
        expect(await session.screen.evaluate<string[]>('window.events')).toEqual(['touchstart', 'touchend', 'click']);
      }
    }
  });
});

describe('a touch gesture on an observed element that left the page', () => {
  it.each<LocatorAction>([
    { kind: 'doubleTap' },
    { kind: 'multiTap', count: 3 },
  ])('is a retryable stale node at once, with no touch: $kind', async (action) => {
    const { worker } = await startWorker({ touchscreen: true });
    const opened = await openHandle(worker);
    try {
      const { handle } = opened;
      const page = await testPage(handle);
      await page.setContent(`<button id="go" style="width:120px;height:60px">Go</button>${LISTEN}`);
      const { root } = await handle.observe({}, call());
      const go = named(root, 'Go');
      if (go === undefined) throw new Error('the page lists no Go button');
      await page.evaluate(() => document.getElementById('go')?.remove());
      const startedAt = Date.now();
      const error = await handle.perform(go.ref, action, call({ timeoutMs: 5_000 })).then(() => undefined, (cause: unknown) => cause);
      expect(error).toMatchObject({ code: 'NODE_STALE', retryable: true });
      expect(Date.now() - startedAt).toBeLessThan(1_000);
      expect(await page.evaluate<string[]>('window.events')).toEqual([]);
    } finally {
      await opened.close();
      await worker.dispose({ signal: AbortSignal.timeout(30_000) });
    }
  });
});
