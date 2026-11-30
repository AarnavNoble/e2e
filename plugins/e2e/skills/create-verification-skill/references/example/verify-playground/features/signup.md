# Sign up and email confirmation

Sign up with an email address on `/signup`; the app emails a confirmation
link, and opening it on `/signup/confirm` confirms the address.

## Sub-features

- `Email` field (`type="email"`) and `Sign up` button. A valid address
  shows the `Check your inbox` heading. The browser blocks most malformed
  addresses; one it lets through that the server rejects, such as
  `a!b@example.com`, stays on the form with the `Enter a valid email
  address` alert.
- The email: subject `Confirm your email`, from `no-reply@playground.test`,
  one link to `/signup/confirm?token=<uuid>`, in the HTML and the text.
- `/signup/confirm` shows `Email confirmed` for a token the server sent,
  and `This link is not valid` for any other.

## How to get to it (user POV)

`/signup`; the nav does not list it. The inbox is the MailDev the config
starts as the `email` service: `services.email.createInbox()` gives an
address no other test uses, and its web UI is at `services.email.url`.

## Driving it with e2e

`tests/email.e2e.ts` signs up with a fresh inbox, waits for the email with
`services.email.waitForMessage(inbox, { subject: 'Confirm your email' })`,
opens its one link from `email.links`, and pins the confirmed page. It
types `services` with `test.extend<{}, {}, typeof config>`. Locators:
`screen.getByRole('textbox', 'Email')`, `screen.getByRole('button',
'Sign up')`, `screen.getByRole('heading', 'Check your inbox')`,
`screen.getByRole('heading', 'Email confirmed')`, `screen.getByRole('alert')`.

## Proof

The heading reads `Check your inbox`, `services.email.messages(inbox)`
holds one email with the subject `Confirm your email`, and opening its
link shows `Email confirmed`. Over MCP, `run_code` reads the same
`services.email`.

## Charters

```
signup-errors|web|default|Starting at /signup, sign up with valid, malformed, and empty addresses; report errors that are missing or misleading, and pages that claim an email was sent when it was not
```

## Gotchas

- Every worker shares one MailDev: read only the emails sent to the
  test's own inbox, and never clear the store.
- The confirmation link points at `127.0.0.1:4271`, so a browser that
  cannot reach the runner's machine cannot open it.
