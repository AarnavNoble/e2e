import { chromium, type Locator as PwLocator, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LocatorExpression, SemanticQuery } from '@e2e-dev/core/engine';
import { web } from '../../src/index.ts';
import { testPage, call, openHandle, startWorker, type OpenedHandle, type AnySurface, type AnyWorker } from '../helpers/harness.ts';

const PAGE = `
<div><li class="x" data-testid="loose">loose</li></div>
<ul id="a" aria-label="Fruits" data-testid="a">
  <li class="x" data-testid="a1">apple</li>
  <li class="x" data-testid="a2">banana<ul data-testid="a2-list"><li class="x" data-testid="a2-inner">plantain</li></ul></li>
</ul>
<ul id="b" aria-label="Greens" data-testid="b"><li class="x" data-testid="b1">kale</li></ul>
<div class="x" data-testid="outside">outside</div>
<div role="group" aria-label="Billing" data-testid="billing"><span class="v" data-testid="billing-v">9.99</span></div>
<div role="group" aria-label="Billing" data-testid="billing-2"><span class="v" data-testid="billing-2-v">19.99</span></div>
<div role="group" aria-label="Billing address" data-testid="address"><span class="v" data-testid="address-v">Main St</span></div>
<section data-testid="grouped"><div role="group"><span class="v">grouped</span></div></section>
<section data-testid="bare"><span class="v">bare</span></section>
<input value="draft" aria-label="Note" data-testid="note">
<iframe id="frame" srcdoc="<ul aria-label='Framed'><li class='x' data-testid='f1'>fig</li></ul>"></iframe>
<iframe id="hidden" style="visibility: hidden" srcdoc="<ul aria-label='Hidden'><li class='x' data-testid='h1'>hidden</li></ul>"></iframe>
<article data-testid="outer"><article data-testid="inner"><p class="direct" data-testid="early">early</p></article><p class="direct" data-testid="late">late</p></article>
<ol id="plans" aria-label="Plans" data-testid="plans"><li data-testid="basic">Basic</li><style>li { margin: 0 }</style><li data-testid="pro">Pro</li><li data-testid="team">Team</li></ol>
<div id="host" data-testid="host"></div>
<section class="pair" data-testid="pair-1"><div class="wrapper"><div class="inner"><button>One</button></div></div></section>
<section class="pair" data-testid="pair-2"><div class="wrapper"><div class="inner"><button>Two</button></div></div></section>
<section data-testid="deck"><div><button data-testid="d1">D1</button></div></section>
<seat-map data-testid="seats"></seat-map><button class="seat" data-testid="9a">9A</button>
<h2>Orders</h2>
<article><order-action></order-action><a href="#receipt" data-testid="receipt">Receipt</a></article>
<article><button data-testid="cancel">Cancel</button></article>
<script>
  document.querySelector('order-action').attachShadow({ mode: 'open' }).innerHTML = '<button data-testid="refund">Refund</button>';
  document.querySelector('seat-map').attachShadow({ mode: 'open' }).innerHTML = '<div id="row" data-testid="row"><button class="seat" data-testid="3a">3A</button></div>';
  const root = document.getElementById('host').attachShadow({ mode: 'closed' });
  root.innerHTML = '<ul aria-label="Shadow"><li class="x" data-testid="s1">shade</li></ul>';
</script>
`;

const exact = (value: string) => ({ kind: 'string', value, exact: true }) as const;
const query = (semantic: SemanticQuery): LocatorExpression => ({ kind: 'query', query: semantic });
const byRole = (role: string, name?: string): LocatorExpression =>
  query({ kind: 'role', value: exact(role), ...(name === undefined ? {} : { name: exact(name) }) });
const css = (selector: string, scope?: LocatorExpression): LocatorExpression => ({
  kind: 'custom',
  type: 'selector',
  value: selector,
  ...(scope === undefined ? {} : { scope }),
});

describe('a selector scoped inside a locator', () => {
  const engine = web({ app: { url: 'http://127.0.0.1/' } });
  let worker: AnyWorker;
  let opened: OpenedHandle;
  let handle: AnySurface;
  const signal = new AbortController().signal;
  const operation = call({ signal, timeoutMs: 5_000 });
  let page: Page;

  const located = async (expression: LocatorExpression) =>
    (await handle.locate(expression, operation)).map((node) => node.testId ?? null);
  const playwright = (locator: PwLocator) => locator.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-testid')));

  beforeAll(async () => {
    ({ worker } = await startWorker(engine));
    opened = await openHandle(worker);
    handle = opened.handle;
    await handle.navigate({ url: 'about:blank' }, operation);
    await (await testPage(handle)).setContent(PAGE);
    const reference = await chromium.launch();
    page = await reference.newPage();
    await page.setContent(PAGE);
    await page.frameLocator('#frame').locator('li').waitFor();
    await page.frameLocator('#hidden').locator('li').waitFor({ state: 'attached' });
  });

  afterAll(async () => {
    await page?.context().browser()?.close();
    await opened?.close();
    await worker?.dispose({ signal: AbortSignal.timeout(30_000) });
  });

  it.each([
    ['CSS under nested and repeated scope matches', 'ul', 'li.x', ['a1', 'a2', 'a2-inner', 'b1']],
    ['a leading // XPath, read from the scope', '#b', '//li', ['b1']],
    [':scope, the scope element itself', '#a', ':scope > li', ['a1', 'a2']],
    [':is() with a :scope branch, whose other branches skip the scope itself', '#a', ':is(:scope > li, ul)', ['a1', 'a2', 'a2-list']],
    [':scope inside :nth-child(of), the scope element itself', '#a', ':nth-child(1 of :scope > li)', ['a1']],
    ['an XPath parent step, which leaves the scope', '[data-testid="a1"]', 'xpath=..', ['a']],
    ['a >> chain', '#a', 'li >> nth=1 >> li', ['a2-inner']],
    ['nested scope matches, in scope order rather than document order', 'article', ':scope > .direct', ['late', 'early']],
    ['a position, which picks from the matches of every scope match together', 'ul', 'li >> nth=0', ['a1']],
    ['children the page does not render, such as a <style>', '#plans', ':scope > *', ['basic', null, 'pro', 'team']],
    ['a light-tree selector, from a scope inside an open shadow root', '#row', 'css:light=button', ['3a']],
    ['a leading ~, with the light DOM of every later sibling before their shadow roots', 'h2', ':scope ~ article button', ['cancel', 'refund']],
    ['a leading + in a selector list, in document order through a shadow root', 'h2', ':scope + article button, :scope + article a', ['refund', 'receipt']],
  ])('matches Playwright for %s', async (_case, scope, selector, expected) => {
    expect(await playwright(page.locator(scope).locator(selector))).toEqual(expected);
    expect(await located(css(selector, css(scope)))).toEqual(expected);
    expect(await located({ kind: 'index', source: css(selector, css(scope)), index: 'last' })).toEqual(expected.slice(-1));
  });

  it('scopes under semantic, filtered, positioned, and union locators the way Playwright does', async () => {
    const fruits = byRole('list', 'Fruits');
    expect(await located(css('li', fruits))).toEqual(await playwright(page.getByRole('list', { name: 'Fruits' }).locator('li')));
    const banana: LocatorExpression = { kind: 'filter', source: byRole('listitem'), hasText: exact('banana') };
    expect(await located(css('li', banana))).toEqual(['a2-inner']);
    expect(await located(css('li', { kind: 'index', source: css('ul'), index: 'last' }))).toEqual(['b1']);
    const both: LocatorExpression = { kind: 'union', left: byRole('list', 'Greens'), right: fruits };
    expect(await located(css(':scope > li', both))).toEqual(['a1', 'a2', 'b1']);
    const billing = query({ kind: 'label', value: exact('Billing') });
    expect(await located(css('.v', billing))).toEqual(['billing-v', 'billing-2-v']);
    const firstBilling: LocatorExpression = { kind: 'index', source: billing, index: 'first' };
    expect(await located(css('.v', { kind: 'filter', source: firstBilling, hasText: exact('9.99') }))).toEqual(['billing-v']);
    expect(await located(css('.v', { kind: 'filter', source: firstBilling, hasText: exact('19.99') }))).toEqual([]);
  });

  it('scopes a screen query under it, and nests inside a frame, as Playwright does', async () => {
    const underSelector: LocatorExpression = { kind: 'query', query: { kind: 'role', value: exact('listitem') }, scope: css('ul', css('#a > li')) };
    expect(await located(underSelector)).toEqual(await playwright(page.locator('#a > li').locator('ul').getByRole('listitem')));
    expect(await located(underSelector)).toEqual(['a2-inner']);
    const nested = css('li', css('ul', { kind: 'custom', type: 'frame', value: '#frame', source: css('body') }));
    expect(await located(nested)).toEqual(await playwright(page.frameLocator('#frame').locator('body').locator('ul').locator('li')));
    expect(await located(nested)).toEqual(['f1']);
  });

  it('serves as a has filter, read under each candidate', async () => {
    const withInner: LocatorExpression = { kind: 'filter', source: css('#a > li'), has: css('li', css('ul')) };
    expect(await located(withInner)).toEqual(await playwright(page.locator('#a > li').filter({ has: page.locator('ul').locator('li') })));
    expect(await located(withInner)).toEqual(['a2']);
    const withGrouped: LocatorExpression = { kind: 'filter', source: css('section'), has: css('.v', css('[role="group"]')) };
    expect(await located(withGrouped)).toEqual(await playwright(page.locator('section').filter({ has: page.locator('[role="group"]').locator('.v') })));
    expect(await located(withGrouped)).toEqual(['grouped']);
    const withLight: LocatorExpression = { kind: 'filter', source: css('#row'), has: css('css:light=button') };
    expect(await located(withLight)).toEqual(await playwright(page.locator('#row').filter({ has: page.locator('css:light=button') })));
    expect(await located(withLight)).toEqual(['row']);
    const lightUnderFirst = css('css:light=button', { kind: 'index', source: css('#row'), index: 'first' });
    expect(await located(lightUnderFirst)).toEqual(await playwright(page.locator('#row').first().locator('css:light=button')));
    expect(await located(lightUnderFirst)).toEqual(['3a']);
    expect(await located({ kind: 'filter', source: css('#row'), has: css('*css:light=button') })).toEqual(['row']);
    const firstLightInDiv: LocatorExpression = { kind: 'filter', source: css('[data-testid="deck"], seat-map'), has: css('css:light=button >> nth=0', css('div')) };
    expect(await located(firstLightInDiv)).toEqual(await playwright(page.locator('[data-testid="deck"], seat-map').filter({ has: page.locator('div').locator('css:light=button >> nth=0') })));
    expect(await located(firstLightInDiv)).toEqual(['deck', 'seats']);
    const firstInner = css('css:light=.inner >> nth=0', css('.wrapper'));
    const pwFirstInner = page.locator('.wrapper').locator('css:light=.inner >> nth=0').getByRole('button');
    const withButton: LocatorExpression = { kind: 'filter', source: css('section.pair'), has: { kind: 'query', query: { kind: 'role', value: exact('button') }, scope: firstInner } };
    expect(await located(withButton)).toEqual(await playwright(page.locator('section.pair').filter({ has: pwFirstInner })));
    expect(await located(withButton)).toEqual(['pair-1', 'pair-2']);
    expect(await located({ kind: 'filter', source: css('section.pair'), hasNot: { kind: 'query', query: { kind: 'role', value: exact('button') }, scope: firstInner } })).toEqual([]);
    const ownWrapperButton: LocatorExpression = { kind: 'filter', source: css('section'), has: { kind: 'query', query: { kind: 'role', value: exact('button') }, scope: css(':scope > .wrapper') } };
    expect(await located(ownWrapperButton)).toEqual(await playwright(page.locator('section').filter({ has: page.locator(':scope > .wrapper').getByRole('button') })));
    expect(await located(ownWrapperButton)).toEqual(['pair-1', 'pair-2']);
    const ownWrapperCss: LocatorExpression = { kind: 'filter', source: css('section'), has: css('button', css(':scope > .wrapper')) };
    expect(await located(ownWrapperCss)).toEqual(await playwright(page.locator('section').filter({ has: page.locator(':scope > .wrapper').locator('button') })));
    expect(await located(ownWrapperCss)).toEqual(['pair-1', 'pair-2']);
    const childWrapperButton: LocatorExpression = { kind: 'filter', source: css('section'), has: { kind: 'query', query: { kind: 'role', value: exact('button') }, scope: css('> .wrapper') } };
    expect(await located(childWrapperButton)).toEqual(await playwright(page.locator('section').filter({ has: page.locator('> .wrapper').getByRole('button') })));
    expect(await located(childWrapperButton)).toEqual(['pair-1', 'pair-2']);
  });

  it('keeps children the page does not render under a semantic scope, as Playwright does', async () => {
    const children = ['basic', null, 'pro', 'team'];
    expect(await playwright(page.getByTestId('plans').locator(':scope > *'))).toEqual(children);
    expect(await located(css(':scope > *', query({ kind: 'testId', value: exact('plans') })))).toEqual(children);
    expect(await located(css(':scope > *', byRole('list', 'Plans')))).toEqual(children);
  });

  it('follows its scope into a frame, and finds nothing under a scope a hidden frame hides', async () => {
    const framed: LocatorExpression = { kind: 'custom', type: 'frame', value: '#frame', source: byRole('list', 'Framed') };
    const [fig] = await handle.locate(css('li', framed), operation);
    expect(fig?.testId).toBe('f1');
    const box = (await page.frameLocator('#frame').locator('li').boundingBox())!;
    expect(fig?.rect?.y).toBeCloseTo(box.y, 3);
    expect(await located(css('li', { kind: 'custom', type: 'frame', value: '#hidden', source: byRole('list', 'Hidden') }))).toEqual([]);
    expect(await located(css('li', { kind: 'custom', type: 'frame', value: '#hidden', source: css('ul') }))).toEqual(['h1']);
    await expect(handle.locate(css('li', { kind: 'custom', type: 'frame', value: '#missing', source: css('ul') }), operation)).rejects.toMatchObject({
      code: 'FRAME_NOT_FOUND',
    });
  });

  it('reaches under a scope inside a closed shadow root, as Playwright does from that element', async () => {
    expect(await located(css('li', byRole('list', 'Shadow')))).toEqual(['s1']);
    expect(await located(css('xpath=./li', byRole('list', 'Shadow')))).toEqual(['s1']);
    expect(await located(css(':scope > li', byRole('list', 'Shadow')))).toEqual([]);
  });

  it('refuses a display-value scope, whose predicate lives outside Playwright', async () => {
    await expect(handle.locate(css('span', query({ kind: 'displayValue', value: exact('draft') })), operation)).rejects.toMatchObject({
      code: 'UNSUPPORTED_CAPABILITY',
    });
  });
});
