import { expect, test as base } from 'vitest';
import { launch, type Host } from '@e2e-dev/core';
import { createAgent } from '@e2e-dev/core/agent';
import { web, type WebContextMembers } from '@e2e-dev/web/engine';
import { gateway } from 'ai';

const test = base.extend<{ host: Host<WebContextMembers> }>({
  host: [async ({}, use) => {
    const host = await launch(web(), {
      app: { url: 'http://127.0.0.1:3000' },
      handleSignals: false,
    });
    try {
      await use(host);
    } finally {
      await host.close();
    }
  }, { scope: 'file' }],
});

test('applies a coupon', async ({ host, signal, task }) => {
  await using session = await host.newSession({ signal });
  const agent = createAgent(session, {
    model: gateway('anthropic/claude-sonnet-5-5'),
    cache: { dir: '.e2e/cache' },
  });

  await session.app.open('/products/A-1001');
  await agent.act('add the item to the cart and apply SAVE10', {
    cacheKey: task.name,
  });
  await session.screen.getByRole('button', /pay now/i).waitFor();
  const total = await session.screen.getByTestId('order-total').textContent();
  expect(total).toContain('$90');
});
