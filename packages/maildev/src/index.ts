/**
 * `@e2e-dev/maildev` public surface: `maildev()`, a service that runs MailDev
 * so tests can read the emails the app under test sends.
 */

export { maildev } from './maildev.ts';
export type { MailDevEmail, MailDevService, WaitForMessageOptions } from './maildev.ts';
