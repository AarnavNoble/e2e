import { expect } from 'e2e';
import { test } from './fixtures.ts';

test('signing up emails a link that confirms the address', async ({ app, screen, services }) => {
  const inbox = await services.email.createInbox();

  await app.open('/signup');
  await screen.getByRole('textbox', { name: 'Email' }).fill(inbox);
  await screen.getByRole('button', { name: 'Sign up' }).click();

  const email = await services.email.waitForMessage(inbox, { subject: 'Confirm your email' });
  const link = email.links.find((url) => url.includes('/confirm'));

  expect(link).toBeDefined();

  await app.open(link ?? '/');
  await expect(screen.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
});
