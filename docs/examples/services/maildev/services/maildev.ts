import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineService } from 'e2e';
import { MailDev } from 'maildev';

export const email = defineService({
  async *start() {
    const mailDirectory = await mkdtemp(join(tmpdir(), 'maildev-'));

    try {
      const maildev = new MailDev({
        smtp: 0,
        ip: '127.0.0.1',
        web: 0,
        webIp: '127.0.0.1',
        mailDirectory,
        silent: true,
      });

      const { api, smtp } = await maildev.start();
      const web = api?.getAddress();

      if (!web) {
        await maildev.stop();

        throw new Error('The MailDev web server has no address.');
      }

      yield {
        url: `http://${web.host}:${web.port}`,
        smtp: smtp.getAddress(),
      };

      await maildev.stop();
    } finally {
      await rm(mailDirectory, { recursive: true, force: true });
    }
  },
});
