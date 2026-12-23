import { defineConfig, server } from 'e2e';
import { web } from '@e2e-dev/web';
import { email } from './services/maildev.ts';

export default defineConfig({
  projectId: 'dev.example.signup',
  services: {
    email,
    // The app under test, started after MailDev so its env can point at it.
    app: server({
      executable: 'node',
      args: ['app/server.mjs'],
      needs: { email },
      env: ({ port, services }) => ({
        PORT: String(port),
        SMTP_HOST: services.email.smtp.host,
        SMTP_PORT: String(services.email.smtp.port),
      }),
    }),
  },
  targets: [{ name: 'web', engine: web({ app: { service: 'app' } }) }],
});
