import type { E2EConfig } from 'e2e';
import base from './e2e.config.ts';

/**
 * Reporter stress suite: failures, timeouts, skips, flakes, hostile titles.
 * Never part of CI. It sends no email, so it starts no MailDev service and
 * gives the playground no SMTP address.
 */
export default {
  ...base,
  projectId: 'dev.e2e.testbed-stress',
  tests: ['tests-stress/**/*.e2e.ts'],
  services: {},
  targets: base.targets.map((target) => ({ ...target, app: { ...target.app, command: { ...target.app.command, env: { PORT: '4271' } } } })),
} satisfies E2EConfig;
