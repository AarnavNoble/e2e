/**
 * A dependency-free SMTP client: enough to hand one email to a local server
 * with no TLS and no authentication, like the MailDev the default config
 * starts as a service.
 */

import { once } from 'node:events';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';

/** Sends one email with a plain text and an HTML part, and resolves once the server accepted it. */
export async function sendMail({ host, port, from, to, subject, text, html }) {
  const socket = connect({ host, port });

  // A server that accepts the connection and then never answers would hang
  // the sign-up request: give up after 10 idle seconds.
  socket.setTimeout(10_000, () => socket.destroy(new Error('the SMTP server did not answer within 10 seconds')));

  await once(socket, 'connect');

  const lines = createInterface({ input: socket, crlfDelay: Infinity })[Symbol.asyncIterator]();

  const expectReply = async (code) => {
    while (true) {
      const { value, done } = await lines.next();

      if (done) {
        throw new Error(`the SMTP server closed the connection while ${code} was expected`);
      }

      // `250-` continues a multiline reply, `250 ` ends it.
      if (/^\d{3}( |$)/.test(value)) {
        if (!value.startsWith(code)) {
          throw new Error(`expected SMTP ${code}, got: ${value}`);
        }

        return;
      }
    }
  };

  const command = async (line, code) => {
    socket.write(`${line}\r\n`);

    await expectReply(code);
  };

  const boundary = 'playground-boundary';

  const message = [
    `From: Playground <${from}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    text,
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    '',
    html,
    `--${boundary}--`,
  ]
    .join('\n')
    .split('\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');

  try {
    await expectReply('220');
    await command('EHLO playground', '250');
    await command(`MAIL FROM:<${from}>`, '250');
    await command(`RCPT TO:<${to}>`, '250');
    await command('DATA', '354');
    await command(`${message}\r\n.`, '250');

    // The 250 after the message means the server accepted it, so a
    // connection that closes before its reply to QUIT is not a failed send.
    await command('QUIT', '221').catch(() => undefined);
  } finally {
    socket.destroy();
  }
}
