import { defineConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { maildev } from '@e2e-dev/maildev';

export default defineConfig({
  projectId: 'dev.example.signup',
  services: { email: maildev() },
  targets: [
    {
      name: 'web',
      engine: web(),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          executable: 'node',
          args: ['app/server.mjs'],
          env: ({ services }) => ({
            PORT: '{port}',
            SMTP_HOST: services.email.smtp.host,
            SMTP_PORT: String(services.email.smtp.port),
          }),
        },
      },
    },
  ],
});
