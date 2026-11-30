import { defineConfig } from 'vitest/config';

/** Tests start the real MailDev on loopback ports and send it email over SMTP. */
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    pool: 'forks',
  },
});
