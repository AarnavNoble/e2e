/** MailDev as an e2e service: a local SMTP server and web UI that keep the emails the app sends. */

import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { defineService, type Service } from 'e2e';
import { Parser } from 'htmlparser2';
import type { Servers } from 'maildev';

const HOST = '127.0.0.1';

const DEFAULT_WAIT_TIMEOUT_MS = 10_000;

const POLL_INTERVAL_MS = 100;


/** An email MailDev received, as plain data. */
export type MailDevEmail = {
  /** MailDev's id for the email. */
  readonly id: string;
  /** The first address in the `From` header, else the SMTP sender. */
  readonly from: string;
  /** The addresses in the `To` header. */
  readonly to: readonly string[];
  readonly subject: string;
  /** The `Date` header, else the time MailDev received the email. */
  readonly date: Date;
  /** MailDev's parsed text body, which it derives from the HTML when the email has no text part, else `''`. */
  readonly text: string;
  /** MailDev's parsed HTML body, with inline `cid:` images turned into `data:` URLs, or `''` when the email has none. */
  readonly html: string;
  /**
   * The `http` and `https` links, in order, without duplicates: the `href` of
   * every `<a>` element when the email has HTML, else the URLs in the text body.
   */
  readonly links: readonly string[];
};

export type WaitForMessageOptions = {
  /** A string the subject must contain, or a regular expression it must match. */
  readonly subject?: string | RegExp;
  /** Milliseconds to wait before throwing. Default 10000. */
  readonly timeout?: number;
};

/** The value tests receive as `services.<name>`. */
export type MailDevService = {
  /** The MailDev web UI. Its REST API is under `/api`, such as `/api/email`. */
  readonly url: string;
  /** Where the app sends email over SMTP, with no TLS and no authentication. */
  readonly smtp: { readonly host: string; readonly port: number };
  /** Returns an address no other test uses, so each test reads only its own emails. */
  createInbox(): string;
  /** The emails sent to `address` (To, Cc, or Bcc), oldest first. */
  messages(address: string): Promise<MailDevEmail[]>;
  /** Waits for the first email to `address` whose subject matches, and throws when none arrives within the timeout. */
  waitForMessage(address: string, options?: WaitForMessageOptions): Promise<MailDevEmail>;
};

/**
 * MailDev as a service: one SMTP server and web UI on free loopback ports for
 * the run, shared by every worker. Emails stay in memory and in a temporary
 * directory that is removed when the service stops.
 */
export function maildev(): Service<MailDevService> {
  return defineService({
    // MailDev's SMTP server waits up to 30 seconds for open client connections
    // when it closes, longer than the runner's default of 10 seconds.
    shutdownTimeout: 35_000,
    async *start() {
      // Every worker imports the config, and with it this module. MailDev
      // brings fastify, socket.io, jsdom, and mailparser, so it loads only
      // in the process that starts the service.
      const { MailDev } = await import('maildev');
      const mailDirectory = await mkdtemp(join(tmpdir(), 'e2e-maildev-'));

      try {
        const server = new MailDev({ smtp: 0, ip: HOST, web: 0, webIp: HOST, mailDirectory, silent: true });
        const servers = await server.start();
        const stopped = new AbortController();

        try {
          const web = servers.api?.getAddress();

          if (web === undefined || web === null) {
            throw new Error('MailDev started without its web server');
          }

          const messages = (address: string) => readMessages(servers, address);

          const service: MailDevService = {
            url: `http://${HOST}:${web.port}`,
            smtp: { host: HOST, port: servers.smtp.getPort() },
            createInbox: () => `${randomUUID()}@maildev.test`,
            messages,
            waitForMessage: async (address, { subject, timeout = DEFAULT_WAIT_TIMEOUT_MS } = {}) => {
              const deadline = Date.now() + timeout;

              while (true) {
                const received = await messages(address);
                const match = received.find((email) => matchesSubject(email.subject, subject));

                if (match !== undefined) {
                  return match;
                }

                const remaining = deadline - Date.now();

                if (remaining <= 0) {
                  throw new Error(timeoutMessage(address, subject, timeout, received));
                }

                await setTimeout(Math.min(POLL_INTERVAL_MS, remaining), undefined, { signal: stopped.signal });
              }
            },
          };

          yield service;
        } finally {
          stopped.abort();

          await server.stop();
        }
      } finally {
        await rm(mailDirectory, { recursive: true, force: true });
      }
    },
  });
}

/** The emails whose SMTP recipients include `address`, which covers To, Cc, and Bcc. */
async function readMessages(servers: Servers, address: string): Promise<MailDevEmail[]> {
  const wanted = address.toLowerCase();
  const emails = await servers.storage.getAll();

  return emails
    .filter((email) => email.envelope.to.some((recipient) => recipient.address.toLowerCase() === wanted))
    .map((email) => {
      const text = email.text ?? '';
      const html = email.html ?? '';

      return {
        id: email.id,
        from: email.from[0]?.address ?? email.envelope.from.address,
        to: email.to.map((recipient) => recipient.address),
        subject: email.subject,
        date: email.time,
        text,
        html,
        links: findLinks(html, text),
      };
    });
}

/** The `http` and `https` links of an email: its anchors when it has HTML, else the URLs in its text. */
function findLinks(html: string, text: string): string[] {
  const links = html === '' ? [...text.matchAll(/https?:\/\/[^\s<>"]+/gi)].map((match) => trimProse(match[0])) : anchorHrefs(html);

  return [...new Set(links)].filter((link) => /^https?:\/\//i.test(link) && URL.canParse(link));
}

/**
 * The `href` of every `<a>` element, with character references decoded and
 * tabs and line breaks removed, as a browser does. Comments hold no elements,
 * so a commented-out anchor is left out.
 */
function anchorHrefs(html: string): string[] {
  const hrefs: string[] = [];

  const parser = new Parser({
    onopentag: (name, attributes) => {
      if (name === 'a' && attributes.href !== undefined) {
        hrefs.push(attributes.href.replace(/[\t\n\r]/g, '').trim());
      }
    },
  });

  parser.end(html);

  return hrefs;
}

/**
 * Drops the punctuation that ends a sentence, closes a quote, or closes
 * parentheses around a URL in prose. A closing bracket stays when the URL
 * opens it too, as in `https://en.wikipedia.org/wiki/Foo_(bar)`.
 */
function trimProse(url: string): string {
  const unbalanced = (open: string, close: string) => url.split(close).length > url.split(open).length;

  while (true) {
    if (/[.,;:!?']$/.test(url) || (url.endsWith(')') && unbalanced('(', ')')) || (url.endsWith(']') && unbalanced('[', ']'))) {
      url = url.slice(0, -1);
    } else {
      return url;
    }
  }
}

/** Whether `subject` contains `expected` (a string) or matches it (a regular expression). No `expected` matches every subject. */
function matchesSubject(subject: string, expected: string | RegExp | undefined): boolean {
  if (expected === undefined) {
    return true;
  }

  if (typeof expected === 'string') {
    return subject.includes(expected);
  }

  // `search` ignores `lastIndex`, so a regular expression with the `g` flag matches the same way on every poll.
  return subject.search(expected) !== -1;
}

/** The error message of a wait that timed out, naming the subjects of the emails the address did receive. */
function timeoutMessage(address: string, subject: string | RegExp | undefined, timeout: number, received: readonly MailDevEmail[]): string {
  const filter = subject === undefined ? '' : typeof subject === 'string' ? ` with a subject containing ${JSON.stringify(subject)}` : ` with a subject matching ${subject}`;
  const seen = received.length === 0 ? 'none' : received.map((email) => JSON.stringify(email.subject)).join(', ');

  return `No email to ${address}${filter} arrived within ${timeout} ms. Subjects of the emails it received: ${seen}.`;
}
