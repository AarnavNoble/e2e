/** Routes: a location reduced to the screen it names, across the URL shapes apps use. */

import { describe, expect, it } from 'vitest';
import { appLocation, appNavigation, routeLocation, sameRoute } from '@e2e-dev/core/lib/cache/route';

/** Whether every location names the same screen as the first. */
const alike = (first: string, ...others: string[]) => others.every((other) => sameRoute(first, other));

describe('route identity', () => {
  it('abstracts the ids apps mint: uuids, hex and digit runs, random tokens, prefixed record ids', () => {
    expect(alike('/runs/3f2504e0-4f89-11d3-9a0c-0305e82c3301', '/runs/8374a7a7-a64a-422d-9183-4350756c7f07')).toBe(true);
    expect(alike('/projects/a77c12665e90/tests', '/projects/0c1d2e3f4a5b/tests')).toBe(true);
    expect(alike('/orders/42', '/orders/7')).toBe(true);
    expect(alike('/blog/2024/09/18/launch-day', '/blog/2025/01/02/launch-day')).toBe(true);
    expect(alike('/dashboard/e2e-45961c4c/projects/0c1d2e3f4a5b', '/dashboard/e2e-12345678/projects/a77c12665e90')).toBe(true);
    expect(alike('/keys/omk_7Qx9Lm2Pz4Rt8Wv1', '/keys/omk_1Ab2Cd3Ef4Gh5Ij')).toBe(true);
    expect(alike('/projects/PROJ-016', '/projects/PROJ-017')).toBe(true);
    expect(alike('/invoices/INV-2041', '/invoices/INV-87')).toBe(true);
  });

  it('keeps the words a router owns: versions, locales, capitalized and dashed slugs', () => {
    for (const [location, other] of [
      ['/projects/integrations', '/projects/settings'],
      ['/api/v2/companies-v2/new', '/api/v3/companies-v2/new'],
      ['/en-US/settings/general', '/de-DE/settings/general'],
      ['/Products/Summer-Sneaker', '/Products/Winter-Boot'],
      ['/users/john_doe', '/users/jane_doe'],
      ['/news/page-2', '/news/page-3'],
      ['/tags/c++', '/tags/c'],
      ['/shop/%E9%9E%8B', '/shop/x'],
      ['/projects/new', '/projects/a77c12665e90'],
      ['/projects', '/projects/a77c12665e90'],
    ] as const) {
      expect(alike(location, location), location).toBe(true);
      expect(alike(location, other), location).toBe(false);
    }
    expect(alike('/shop/%E9%9E%8B', '/shop/\u978b')).toBe(true);
  });

  it('ignores the fragment and a trailing slash, and keeps the origin a location names', () => {
    expect(alike('/companies', '/companies/', '/companies#top')).toBe(true);
    expect(alike('/settings', '/settings?')).toBe(true);
    expect(alike('https://app.example.test/companies?x=1', 'https://app.example.test/companies?x=2')).toBe(true);
    expect(alike('https://app.example.test/companies', '/companies')).toBe(false);
    expect(alike('http://127.0.0.1:4400/shop', 'http://localhost:4400/shop')).toBe(false);
  });

  it('keeps the query as part of the screen, with minted values as ids, in any order', () => {
    expect(alike('/task?mode=unsafe', '/task?mode=safe')).toBe(false);
    expect(alike('/companies?search=E2E+abc&page=2', '/companies?page=3&search=other+term')).toBe(true);
    expect(alike('/companies?tab=notes&sort=name', '/companies?sort=name&tab=notes')).toBe(true);
    expect(alike('/companies?tab=notes', '/companies?tab=files')).toBe(false);
    expect(alike('/companies', '/companies?tab=notes')).toBe(false);
    // Ids, cache busters, signed tokens, timestamps, and dates are the run's, not the screen's.
    expect(alike(
      '/list?id=42&_=1727780000&token=eyJhbGciOiJIUzI1NiJ9.x1.y2&at=2026-10-01T10:00:00Z',
      '/list?id=7&_=1727780999&token=eyJhbGciOiJIUzI1NiJ9.a9.b8&at=2026-10-02T11:30:00Z',
    )).toBe(true);
    expect(alike('/r?8f14e45fceea167a', '/r?c9f0f895fb98ab91')).toBe(true);
    expect(alike('/tickets?open=INV-2041', '/tickets?open=INV-87')).toBe(true);
    expect(alike('/reports?from=2026-10-01&view=week', '/reports?from=2026-10-02&view=week')).toBe(true);
    expect(alike('/reports?from=2026-10-01&view=week', '/reports?from=2026-10-01&view=month')).toBe(false);
  });

  it('routes by the fragment when the app does, its query included', () => {
    expect(alike('/#/companies/8374a7a7-a64a-422d-9183-4350756c7f07', '/companies/1')).toBe(true);
    expect(alike('/app/#/settings?tab=2', '/settings?tab=3')).toBe(true);
    expect(alike('/app/?lang=en#/settings?tab=billing', '/settings?lang=en&tab=billing')).toBe(true);
    expect(alike('https://app.example.test/#/orders/42', 'https://app.example.test/orders/7')).toBe(true);
  });

  it('treats a segment with whitespace as a record name, and a literal plus as a literal', () => {
    expect(alike('/companies/Acme%20Corp', '/companies/Acme Corp', '/companies/42')).toBe(true);
    expect(alike('/companies/Acme+Corp', '/companies/42')).toBe(false);
  });

  it('keeps an encoded slash inside a segment from becoming a segment', () => {
    expect(alike('/a%2Fb/c', '/a/b/c')).toBe(false);
  });

  it('keeps a location that is not a web address as itself: a device screen title, a browser page', () => {
    for (const location of ['Settings', 'General > About', 'about:blank', 'chrome-error://chromewebdata/']) {
      expect(alike(location, location), location).toBe(true);
    }
    expect(alike('Settings', 'General')).toBe(false);
    expect(alike('Settings', '/Settings')).toBe(false);
  });
});

describe('routeLocation', () => {
  it('spells a location with every minted segment and every query value as :id', () => {
    expect(routeLocation('/orders/123/edit')).toBe('/orders/:id/edit');
    expect(routeLocation('/auth/magic/Zx8aQ2pLmN4tR7')).toBe('/auth/magic/:id');
    expect(routeLocation('/callback?state=eyJhbGciOi.x1.y2&code=482913')).toBe('/callback?code=:id&state=:id');
    expect(routeLocation('/settings?tab=notes#top')).toBe('/settings?tab=:id');
    expect(routeLocation('/search?q=&page=2')).toBe('/search?page=:id&q=');
    expect(routeLocation('/#/companies/1?view=list')).toBe('/#/companies/:id?view=:id');
    expect(routeLocation('https://idp.test/authorize?client_id=app&nonce=n0nce4c0ffee99')).toBe('https://idp.test/authorize?client_id=:id&nonce=:id');
    expect(routeLocation('/files/a%2Fb/caf%C3%A9')).toBe('/files/a%2Fb/caf%C3%A9');
  });

  it('stores no query code, even one the route rule reads as a word', () => {
    // RFC 6749's example code: letters only but for one digit, so not minted.
    expect(sameRoute('/callback?code=SplxlOBeZQQYbYS6WxSbIA', '/callback?code=other')).toBe(false);
    expect(routeLocation('/callback?code=SplxlOBeZQQYbYS6WxSbIA')).toBe('/callback?code=:id');
    expect(routeLocation('/orders/123/?code=SplxlOBeZQQYbYSWxSbIAqrTuvXyz')).toBe('/orders/:id?code=:id');
  });

  it('stores a web address that holds a secret marker as its markers alone, since the secret may hold its punctuation', () => {
    for (const location of [
      '/invite/<secret:token>/accept',
      '/invite/x<secret:token>y',
      'https://idp.test/invite/<secret:token>',
      '<secret:token>/accept?code=Xy9',
      // A secret that ended in `?code=`: the value after it reads as a path segment.
      '/<secret:token>/SyntheticNonce',
      'http://127.0.0.1:4280<secret:token>color=Lavender',
    ]) {
      expect(routeLocation(location)).toBe('<secret:token>');
    }
    expect(routeLocation('https://<secret:tenant>.example.org/callback?code=SampleOnlyDoNotUse')).toBe('<secret:tenant>');
    expect(routeLocation('<secret:gateway>:8443/callback?code=SyntheticCallbackValue')).toBe('<secret:gateway>');
    // A URL parser spells a marker percent-encoded.
    expect(routeLocation('/%3Csecret:callback%3ESampleCallbackWord')).toBe('<secret:callback>');
    // A query value that is a marker is a query value.
    expect(routeLocation('/invite?code=<secret:token>')).toBe('<secret:token>');
    // A device title that opens with a marker is no address.
    expect(routeLocation('<secret:app> › Settings')).toBe('<secret:app> › Settings');
    expect(routeLocation('<secret:app> › Delete it?')).toBe('<secret:app> › Delete it?');
  });

  it('reads a marker of any secret name the config takes, a credential\'s password handle included', () => {
    // Config does not check secret names, and the ledger writes each name as given.
    for (const name of ['oauth:cb', 'staging url', 'qa@acme.test.password', 'idp/url', 'a>b']) {
      expect(routeLocation(`http://127.0.0.1:4393<secret:${name}>SplxlOBeZQQYbYSWxSbIAqrTuvXyz/`)).toBe(`<secret:${name.split('>')[0]}>`);
      expect(routeLocation(`/orders/<secret:${name}>/SyntheticNonce?code=SplxlOBeZQQYbYSWxSbIAqrTuvXyz`)).toBe(`<secret:${name.split('>')[0]}>`);
      expect(routeLocation(`<secret:${name}>/callback?code=SyntheticCallbackValue`)).toBe(`<secret:${name.split('>')[0]}>`);
    }
    // A URL parser percent-encodes the brackets and the name's own characters.
    expect(routeLocation('/%3Csecret:staging%20url%3ESampleCallbackWord')).toBe('<secret:staging url>');
    // A name with an opening bracket is read to the first closing one.
    expect(routeLocation('<secret:a<b>/callback?code=SyntheticCallbackValue')).toBe('<secret:a<b>');
    expect(routeLocation('https://app.test/x<secret:a<b>SampleCallbackWord')).toBe('<secret:a<b>');
    // A marker the patterns cannot close still keeps the rest of a web address out.
    expect(routeLocation('/orders/<secret:<odd>SampleCallbackWord')).not.toContain('SampleCallbackWord');
  });

  it('stores a path token with fewer than two digits as a route word', () => {
    // As the guide says: a magic-link token in the path needs two digits to read as minted.
    expect(routeLocation('/magic/SplxlOBeZQQYbYS6WxSbIA')).toBe('/magic/SplxlOBeZQQYbYS6WxSbIA');
    expect(routeLocation('/magic/SplxlOBeZQQYbYS6WxSbIA2')).toBe('/magic/:id');
  });


  it('keeps the query values out of a file app\'s location, and spells its path as a route', () => {
    expect(routeLocation('file:///srv/app/about.html?tab=summary')).toBe('file:///srv/app/about.html?tab=:id');
    expect(routeLocation('file:///srv/app/index.html#/orders/123')).toBe('file:///srv/app/index.html#/orders/:id');
    expect(routeLocation('file:///index.html')).toBe('file:///index.html');
    expect(routeLocation('file:///')).toBe('file:///');
  });

  it('keeps the query values out of an address on another hierarchical scheme, as a desktop app\'s window loads', () => {
    expect(routeLocation('app://bundle/index.html?token=Zx8aQ2pLmN4tR7vW')).toBe('app://bundle/index.html?token=:id');
    expect(routeLocation('app://bundle/orders/123?code=SplxlOBeZQQYbYS6WxSbIA')).toBe('app://bundle/orders/:id?code=:id');
    expect(routeLocation('app://bundle/index.html#/orders/123')).toBe('app://bundle/index.html#/orders/:id');
    expect(routeLocation('app://bundle/<secret:cb>SampleCallbackWord')).toBe('<secret:cb>');
    // An address with no authority, and a device title, are no such address.
    expect(routeLocation('about:blank')).toBe('about:blank');
    expect(routeLocation('Settings › General')).toBe('Settings › General');
  });

  it('stores a path parameter\'s value as :id, as a query value', () => {
    expect(routeLocation('https://a.test:8080/x;jsessionid=ABCDEF/y')).toBe('https://a.test:8080/x;jsessionid=:id/y');
    expect(routeLocation('/cart;mode/items')).toBe('/cart;mode/items');
  });

  it('stores a token in a path segment as :id, a signed token\'s dots included', () => {
    expect(routeLocation('/reset/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.SflKxwRJSMeKKF2QT4fw')).toBe('/reset/:id');
    expect(routeLocation('/docs/v1.2.3')).toBe('/docs/v1.2.3');
    expect(routeLocation('/settings/notifications')).toBe('/settings/notifications');
  });

  it('spells a fragment route with its document path, so the location names a page the app serves', () => {
    expect(routeLocation('/#/list')).toBe('/#/list');
    expect(routeLocation('/app/#/orders/123?x=abc')).toBe('/app/#/orders/:id?x=:id');
    expect(routeLocation('https://other.test/app/#/orders/123')).toBe('https://other.test/app/#/orders/:id');
  });

  it('spells a lone surrogate a cache file holds as a URL parser does, without throwing', () => {
    expect(routeLocation('/settings/\ud800')).toBe('/settings/%EF%BF%BD');
  });


  it('keeps a location that is not a web address as it is', () => {
    expect(routeLocation('com.example / Settings')).toBe('com.example / Settings');
    expect(routeLocation('about:blank')).toBe('about:blank');
  });

  it('spells a spelling as itself, and two addresses of one route alike', () => {
    for (const location of [
      '/orders/123/edit?tab=notes',
      '/callback?code=482913&state=eyJhbGciOi.x1.y2',
      '/',
      'https://idp.test/a b/c',
      '/invite/<secret:token>',
      '/app/#/orders/123?x=abc',
      'https://<secret:tenant>.example.org/callback?code=abc',
      '<secret:gateway>/orders/123?token=abc',
      '<secret:gateway>:8443/orders/123?token=abc',
      '/x;jsessionid=ABCDEF/y',
      '<secret:invite>welcome?code=MockCallbackCode',
      'file:///index.html',
      'file:///srv/app/about.html?tab=summary',
      '/reset/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.SflKxwRJSMeKKF2QT4fw',
    ]) {
      expect(routeLocation(routeLocation(location))).toBe(routeLocation(location));
    }
    expect(routeLocation('/orders/123?tab=notes')).toBe(routeLocation('/orders/456?tab=history'));
  });
});

describe('appLocation', () => {
  it('keeps a location on the app origin as its path, so another deployment of the app reads alike', () => {
    expect(appLocation('https://pr-12.preview.test/shop?x=1#top', 'https://pr-12.preview.test')).toBe('/shop?x=1#top');
    expect(appLocation('https://other.test/shop', 'https://pr-12.preview.test')).toBe('https://other.test/shop');
    expect(appLocation('https://other.test/shop', undefined)).toBe('https://other.test/shop');
    expect(appLocation('Settings', 'https://pr-12.preview.test')).toBe('Settings');
  });
});

describe('appNavigation', () => {
  const app = 'http://127.0.0.1:4291';

  it('cuts the app origin off an absolute URL and keeps the rest as typed', () => {
    expect(appNavigation('http://127.0.0.1:4291/todos?tab=open#new', app)).toBe('/todos?tab=open#new');
    // Not re-encoded, so `unique()` slots still match.
    expect(appNavigation('http://127.0.0.1:4291/companies/a&b c?q=x y', app)).toBe('/companies/a&b c?q=x y');
    // Leading whitespace and extra slashes, which the URL parser skips.
    expect(appNavigation(' http:////127.0.0.1:4291/todos', app)).toBe('/todos');
    expect(appNavigation('https://app.test:443/x', 'https://app.test')).toBe('/x');
    expect(appNavigation('https://APP.test/x', 'https://app.test')).toBe('/x');
  });

  it('opens a URL with no path at the root, never relative to a base path', () => {
    expect(appNavigation('http://127.0.0.1:4291', app)).toBe('/');
    expect(appNavigation('http://127.0.0.1:4291?q=1', app)).toBe('/?q=1');
    expect(appNavigation('http://127.0.0.1:4291#top', app)).toBe('/#top');
  });

  it('resolves to the URL it was cut from on the recorded origin, and to the same path on another', () => {
    for (const url of ['http://127.0.0.1:4291/todos?tab=open#new', 'http://127.0.0.1:4291/companies/a&b c', 'http://127.0.0.1:4291?q=1', 'http:////127.0.0.1:4291/todos']) {
      expect(new URL(appNavigation(url, app), `${app}/app/`).href).toBe(new URL(url).href);
      expect(new URL(appNavigation(url, app), 'http://127.0.0.1:4292/app/').href).toBe(`http://127.0.0.1:4292${appLocation(url, app)}`);
    }
  });

  it('keeps another origin, a relative reference, credentials, and no app URL as given', () => {
    expect(appNavigation('http://127.0.0.1:4292/todos', app)).toBe('http://127.0.0.1:4292/todos');
    expect(appNavigation('https://docs.example.test/pay', app)).toBe('https://docs.example.test/pay');
    expect(appNavigation('/todos', app)).toBe('/todos');
    expect(appNavigation('todos', app)).toBe('todos');
    expect(appNavigation('about:blank', app)).toBe('about:blank');
    expect(appNavigation('http://user:pass@127.0.0.1:4291/todos', app)).toBe('http://user:pass@127.0.0.1:4291/todos');
    expect(appNavigation('http://127.0.0.1:4291/todos', undefined)).toBe('http://127.0.0.1:4291/todos');
  });

  it('keeps a URL whose rest a parser would read as another host', () => {
    expect(appNavigation('http://127.0.0.1:4291//evil.test/x', app)).toBe('http://127.0.0.1:4291//evil.test/x');
  });
});
