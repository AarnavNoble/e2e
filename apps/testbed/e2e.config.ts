import { defineConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { decisionFilter } from '@e2e-dev/decision';
import { maildev } from '@e2e-dev/maildev';
import { gateway } from 'ai';

export default defineConfig({
  projectId: 'dev.e2e.testbed',
  services: { email: maildev() },
  targets: [
    {
      name: 'web',
      engine: web(),
      app: {
        url: 'http://127.0.0.1:4271',
        command: {
          executable: 'node',
          args: ['app/server.mjs'],
          env: ({ services }) => ({
            PORT: '4271',
            SMTP_HOST: services.email.smtp.host,
            SMTP_PORT: String(services.email.smtp.port),
          }),
        },
      },
    },
  ],
  filters: [decisionFilter({ model: gateway.decisionModel('typesafe-ai/jev') })],
  credentials: {
    admin: {
      username: 'admin',
      password: 'admin-pass',
    },
  },
});
