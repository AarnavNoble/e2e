# @e2e-dev/maildev

Run [MailDev](https://maildev.github.io/maildev/) with
[`e2e`](https://www.npmjs.com/package/e2e). The `maildev()` service starts a
local SMTP server and web UI for the run so tests can read the emails your
app sends.

## Install

```bash
npm install --save-dev @e2e-dev/maildev
```

## Usage

```ts title="e2e.config.ts"
import { defineConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { maildev } from '@e2e-dev/maildev';

export default defineConfig({
  services: { email: maildev() },
  targets: [
    {
      engine: web(),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          executable: 'node',
          args: ['server.mjs'],
          env: ({ services }) => ({ PORT: '{port}', SMTP_HOST: services.email.smtp.host, SMTP_PORT: String(services.email.smtp.port) }),
        },
      },
    },
  ],
});
```

```ts title="tests/signup.e2e.ts"
import { expect, test as base } from 'e2e';
import type config from '../e2e.config.ts';

const test = base.extend<{}, {}, typeof config>({});

test('signing up sends a confirmation link', async ({ app, screen, services }) => {
  const inbox = await services.email.createInbox();

  await app.open('/signup');
  await screen.getByRole('textbox', { name: 'Email' }).fill(inbox);
  await screen.getByRole('button', { name: 'Sign up' }).click();

  const email = await services.email.waitForMessage(inbox, { subject: 'Confirm your email' });

  expect(email.links.some((url) => url.includes('/confirm?token='))).toBe(true);
});
```

The service provides `url` (web UI, REST API under `/api`), `smtp`
(`{ host, port }`, no TLS or login), `createInbox()`, `messages(address)`,
and `waitForMessage(address, { subject, timeout })`. Every worker shares one
MailDev instance, so read only emails sent to the test's own inbox. See the
full docs at
[e2e.com/docs/integrations/maildev](https://e2e.com/docs/integrations/maildev).

## License

Apache-2.0
