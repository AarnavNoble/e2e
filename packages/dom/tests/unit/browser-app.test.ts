import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { browserApp } from '../../src/browser-app.ts';

describe('browserApp', () => {
  it('normalizes the origin and keeps the base path separate from the frame site', () => {
    expect(browserApp('shop.EXAMPLE.co.uk:443/shop/../app')).toEqual({
      base: { href: 'https://shop.example.co.uk/app', origin: 'https://shop.example.co.uk', basePath: '/app' },
      file: false, site: 'example.co.uk', origin: 'https://shop.example.co.uk',
    });
    expect(browserApp('localhost:443').base.href).toBe('http://localhost:443/');
    expect(browserApp('localhost:3000').base.href).toBe('http://localhost:3000/');
    expect(browserApp('file:8443/report').file).toBe(false);
    expect(browserApp('[::1]:8080').site).toBe('[::1]');
  });

  it.each([undefined, '', '  '])('requires a non-empty URL (%s)', (url) => {
    expect(() => browserApp(url)).toThrowError(expect.objectContaining({ code: 'INVALID_CONFIG' }));
  });

  it.each(['ftp://site.test', 'http://site.test', 'https://u:p@site.test', 'https://site.test/?q', 'https://site.test/#x', 'file:///tmp/', 'file://remote/path', '127.0.0.1:0'])('rejects %s', (url) => {
    expect(() => browserApp(url)).toThrowError(expect.objectContaining({ code: 'INVALID_APP_URL' }));
  });

  it('gives a local file no site or origin', () => {
    expect(browserApp(pathToFileURL(path.join(tmpdir(), 'browser-app', 'index.html')).href)).toMatchObject({ file: true, site: undefined, origin: undefined });
  });
});
