import { test as base } from '@playwright/test';
import { launch, type Host, type Session } from '@e2e-dev/core';
import { createAgent, type CachingAgent } from '@e2e-dev/core/agent';
import { mobile, type Device } from '@e2e-dev/mobile/engine';
import { gateway } from 'ai';

type MobileFixtures = { device: Device };

export const test = base.extend<
  { session: Session<MobileFixtures>; agent: CachingAgent },
  { e2eHost: Host<MobileFixtures> }
>({
  e2eHost: [async ({}, use) => {
    const host = await launch(mobile({ platform: 'android' }), {
      app: { bundleId: 'com.example.shop' },
      handleSignals: false,
    });
    try {
      await use(host);
    } finally {
      await host.close();
    }
  }, { scope: 'worker' }],

  session: async ({ e2eHost }, use, testInfo) => {
    const session = await e2eHost.newSession();
    try {
      await use(session);
      if (testInfo.status !== testInfo.expectedStatus) {
        const shot = await session.app.screenshot('failure');
        await testInfo.attach('e2e screenshot', { path: shot, contentType: 'image/png' });
      }
    } finally {
      await session.close();
    }
  },

  agent: async ({ session }, use) => {
    await use(createAgent(session, {
      model: gateway('anthropic/claude-sonnet-5-5'),
      cache: { dir: '.e2e/cache' },
    }));
  },
});
