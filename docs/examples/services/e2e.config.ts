import { defineConfig, server } from 'e2e';
import { web } from '@e2e-dev/web';
import { email } from './services/email.ts';

export default defineConfig({
  projectId: 'dev.example.signup',
  services: {
    email,
    // needs starts email first, so the app's env can point at it.
    app: server({
      executable: 'node',
      args: ['app/server.mjs'],
      needs: { email },
      env: async ({ port, services }) => ({
        PORT: String(port),
        EMAIL_API_URL: services.email.url,
      }),
    }),
  },
  targets: [{ name: 'web', engine: web({ app: { service: 'app' } }) }],
});
