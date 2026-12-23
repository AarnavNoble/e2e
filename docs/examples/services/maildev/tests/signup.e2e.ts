import { randomUUID } from 'node:crypto';
import { expect } from 'e2e';
import { test } from './fixtures.ts';

test('signing up sends a welcome email', async ({ screen, services }) => {
  const address = `${randomUUID()}@maildev.test`;

  await screen.navigate('/');
  await screen.getByRole('textbox', { name: 'Email' }).fill(address);
  await screen.getByRole('button', { name: 'Sign up' }).click();

  await expect(async () => {
    const response = await fetch(
      `${services.email.url}/api/email?envelope.to.address=${encodeURIComponent(address)}`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      expect.objectContaining({
        subject: 'Welcome',
        html: expect.stringContaining('Confirm your email'),
      }),
    ]);
  }).toPass({ timeout: 10_000 });
});
