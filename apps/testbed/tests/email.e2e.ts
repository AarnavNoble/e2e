import { expect, test as base } from 'e2e';
import type config from '../e2e.config.ts';

const test = base.extend<{}, {}, typeof config>({});

test('signing up emails a link that confirms the address', async ({ app, screen, services }) => {
  const inbox = await services.email.createInbox();

  await app.open('/signup');
  await screen.getByRole('textbox', { name: 'Email' }).fill(inbox);
  await screen.getByRole('button', { name: 'Sign up' }).click();
  await expect(screen.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();

  const email = await services.email.waitForMessage(inbox, { subject: 'Confirm your email' });

  expect(email.from).toBe('no-reply@playground.test');
  expect(email.to).toEqual([inbox]);
  expect(email.text).toContain('Confirm your email address');

  const link = email.links.find((url) => url.includes('/signup/confirm?token='));

  expect(link).toBeDefined();
  expect(email.links).toEqual([link]);

  await app.open(link ?? '');
  await expect(screen.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();

  expect(await services.email.messages(inbox)).toHaveLength(1);
});

test('waiting for an email that never arrives fails with the inbox in the error', async ({ services }) => {
  const inbox = await services.email.createInbox();

  const outcome = await services.email.waitForMessage(inbox, { timeout: 200 }).then(
    () => 'an email arrived',
    (error: Error) => error.message,
  );

  expect(outcome).toContain(`No email to ${inbox} arrived within 200 ms`);
});
