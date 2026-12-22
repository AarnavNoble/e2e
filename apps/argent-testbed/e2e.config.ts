import type { E2EConfig } from 'e2e';
import { argent } from '@e2e-dev/argent-cloud';
import { mobile } from '@e2e-dev/mobile';

export default {
  targets: [
    {
      name: 'ios',
      engine: mobile({
        platform: 'ios',
        device: argent(),
        app: {
          bundleId: 'dev.e2e.examples.swiftui',
          appPath: 'build/Build/Products/Debug-iphonesimulator/HelloApp.app',
        },
      }),
    },
    {
      name: 'android',
      engine: mobile({
        platform: 'android',
        device: argent(),
        app: {
          bundleId: 'dev.e2e.examples.compose',
          appPath: '../../examples/with-compose/app/build/outputs/apk/debug/app-debug.apk',
        },
      }),
    },
  ],
  workers: 1,
  fullyParallel: true,
} satisfies E2EConfig;
