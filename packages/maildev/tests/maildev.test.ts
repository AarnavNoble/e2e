import { connect } from 'node:net';
import { once } from 'node:events';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { maildev, type MailDevService } from '../src/index.ts';
import { sendMail } from './helpers/smtp.ts';

/** Starts the service through `start()` and returns its value and the call that runs its stop code. */
async function startService(): Promise<{ service: MailDevService; stop: () => Promise<void> }> {
  const generator = maildev().start({ signal: new AbortController().signal });
  const first = await generator.next();

  if (first.done === true) {
    throw new Error('the service finished without yielding');
  }

  return {
    service: first.value,
    stop: async () => {
      const next = await generator.next();

      expect(next.done).toBe(true);
    },
  };
}

/** Whether nothing accepts a TCP connection on `port` of 127.0.0.1. */
async function refusesConnections(port: number): Promise<boolean> {
  const socket = connect({ host: '127.0.0.1', port });

  try {
    await once(socket, 'connect');
    socket.destroy();

    return false;
  } catch {
    return true;
  }
}

describe('maildev service', () => {
  let service: MailDevService;
  let stop: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    ({ service, stop } = await startService());
  });

  afterAll(async () => {
    await stop?.();
  });

  test('serves the web UI and the REST API on loopback', async () => {
    expect(service.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(service.smtp).toEqual({ host: '127.0.0.1', port: expect.any(Number) });

    const page = await fetch(service.url, { headers: { accept: 'text/html' } });

    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<html');

    const api = await fetch(`${service.url}/api/email`);

    expect(api.status).toBe(200);
  });

  test('gives every inbox a different address', () => {
    const addresses = Array.from({ length: 20 }, () => service.createInbox());

    expect(new Set(addresses).size).toBe(20);
    expect(addresses[0]).toMatch(/^[\w-]+@maildev\.test$/);
  });

  test('lists the emails sent to an inbox as plain data, and no one else’s', async () => {
    const inbox = service.createInbox();
    const other = service.createInbox();

    await sendMail({ ...service.smtp, from: 'App <no-reply@example.com>', to: [inbox], subject: 'Welcome', text: 'Hello there' });
    await sendMail({ ...service.smtp, from: 'no-reply@example.com', to: [other], subject: 'Not yours', text: 'Elsewhere' });

    const messages = await service.messages(inbox);

    expect(messages).toEqual([
      {
        id: expect.any(String),
        from: 'no-reply@example.com',
        to: [inbox],
        subject: 'Welcome',
        date: expect.any(Date),
        text: 'Hello there\n',
        html: '',
        links: [],
      },
    ]);
    expect(structuredClone(messages)).toEqual(messages);
    expect(await service.messages(service.createInbox())).toEqual([]);
  });

  test('finds an inbox’s email when the inbox is only a Bcc recipient, in any letter case', async () => {
    const inbox = service.createInbox();

    await sendMail({ ...service.smtp, from: 'no-reply@example.com', to: ['someone@example.com'], bcc: [inbox], subject: 'Copy' });

    expect(await service.messages(inbox.toUpperCase())).toEqual([expect.objectContaining({ subject: 'Copy', to: ['someone@example.com'] })]);
  });

  test('takes the links of an email with HTML from its anchors, not from its text', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Confirm your email',
      text: 'Confirm at https://app.example.com/confirm?token=abc&next=%2F or read https://example.com/text-only',
      html: [
        '<p><a href="https://app.example.com/confirm?token=abc&amp;next=%2F">Confirm</a></p>',
        "<p><a href='http://example.com/terms'>Terms</a> <a href=\"mailto:help@example.com\">Help</a></p>",
      ].join(''),
    });

    const [email] = await service.messages(inbox);

    expect(email?.links).toEqual(['https://app.example.com/confirm?token=abc&next=%2F', 'http://example.com/terms']);
  });

  test('decodes the character references templates write into an href, such as &#x3D; and &equals;', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Reset your password',
      html: '<a href="https://app.example.com/reset?token&#x3D;abc&amp;user&equals;ada">Reset</a>',
    });

    const [email] = await service.messages(inbox);

    expect(email?.links).toEqual(['https://app.example.com/reset?token=abc&user=ada']);
  });

  test('lists each anchor of an HTML-only email once, and no commented-out anchor, image, or stylesheet', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Newsletter',
      html: [
        '<link rel="stylesheet" href="https://example.com/style.css">',
        '<p><a href="https://example.com/home">Home</a><a href="https://example.com/blog">Blog</a></p>',
        '<!-- <a href="https://example.com/old">Old</a> -->',
        '<img src="https://example.com/logo.png" alt="Logo">',
        "<p><a href=\"https://example.com/it's here\">Quote</a></p>",
      ].join(''),
    });

    const [email] = await service.messages(inbox);

    expect(email?.text).toContain('Home');
    expect(email?.links).toEqual(['https://example.com/home', 'https://example.com/blog', "https://example.com/it's here"]);
  });

  test('takes the links of a text-only email from its URLs, keeping a parenthesis the URL opens', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Reading',
      text: 'Read https://en.wikipedia.org/wiki/Foo_(bar), then ask (see https://example.com/help) or [https://example.com/a_[b]].',
    });

    const [email] = await service.messages(inbox);

    expect(email?.links).toEqual(['https://en.wikipedia.org/wiki/Foo_(bar)', 'https://example.com/help', 'https://example.com/a_[b]']);
  });

  test('keeps an apostrophe inside a text URL, drops a closing quote, and skips a URL with no host', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Profiles',
      text: "See https://example.com/O'Brien, the page 'https://example.com/quoted', and a link to https://... that was never filled in.",
    });

    const [email] = await service.messages(inbox);

    expect(email?.links).toEqual(["https://example.com/O'Brien", 'https://example.com/quoted']);
  });

  test('removes tabs and line breaks from an href, as a browser does', async () => {
    const inbox = service.createInbox();

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Wrapped link',
      html: '<a href="\n  https://app.example.com/confirm?\n\ttoken=abc\n">Confirm</a>',
    });

    const [email] = await service.messages(inbox);

    expect(email?.links).toEqual(['https://app.example.com/confirm?token=abc']);
  });

  test('keeps the HTML with its inline images as data URLs', async () => {
    const inbox = service.createInbox();
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    await sendMail({
      ...service.smtp,
      from: 'no-reply@example.com',
      to: [inbox],
      subject: 'Logo',
      related: { html: '<p><img src="cid:logo@example.com" alt="Logo"></p>', cid: 'logo@example.com', png: pixel },
    });

    const [email] = await service.messages(inbox);

    expect(email?.html).toContain(`src="data:image/png;base64,${pixel}"`);
    expect(email?.html).not.toContain('cid:');
  });

  test('waits for an email that arrives later and matches the subject', async () => {
    const inbox = service.createInbox();

    setTimeout(() => {
      void sendMail({ ...service.smtp, from: 'no-reply@example.com', to: [inbox], subject: 'Your code is 123456', text: 'Code' });
    }, 300);

    await sendMail({ ...service.smtp, from: 'no-reply@example.com', to: [inbox], subject: 'Welcome', text: 'Hi' });

    expect(await service.waitForMessage(inbox, { subject: /code is \d+/g })).toMatchObject({ subject: 'Your code is 123456' });
    expect(await service.waitForMessage(inbox, { subject: 'Welcome' })).toMatchObject({ subject: 'Welcome' });
    expect(await service.waitForMessage(inbox)).toMatchObject({ subject: 'Welcome' });
  });

  test('throws when no matching email arrives within the timeout, naming what did arrive', async () => {
    const inbox = service.createInbox();

    await sendMail({ ...service.smtp, from: 'no-reply@example.com', to: [inbox], subject: 'Welcome', text: 'Hi' });

    await expect(service.waitForMessage(inbox, { subject: 'Reset', timeout: 300 })).rejects.toThrow(
      `No email to ${inbox} with a subject containing "Reset" arrived within 300 ms. Subjects of the emails it received: "Welcome".`,
    );
    await expect(service.waitForMessage(service.createInbox(), { timeout: 200 })).rejects.toThrow(/arrived within 200 ms\. Subjects of the emails it received: none\./);
  });
});

test('closes the SMTP and web ports when the service stops', async () => {
  const { service, stop } = await startService();
  const webPort = Number(new URL(service.url).port);

  expect(await refusesConnections(service.smtp.port)).toBe(false);

  await stop();

  expect(await refusesConnections(service.smtp.port)).toBe(true);
  expect(await refusesConnections(webPort)).toBe(true);
});

test('ends a pending wait when the service stops', async () => {
  const { service, stop } = await startService();
  const waiting = service.waitForMessage(service.createInbox(), { timeout: 60_000 }).then(
    () => 'an email arrived',
    (error: Error) => error.name,
  );

  await stop();

  expect(await waiting).toBe('AbortError');
});
