import { test } from './fixtures.ts';

test('turns on dark mode', async ({ session, agent }, testInfo) => {
  await session.app.open();
  await agent.act('open settings and turn on dark mode', {
    cacheKey: testInfo.titlePath.join(' > '),
  });
  await session.screen.getByRole('switch', 'Dark mode', { checked: true }).waitFor();
});
