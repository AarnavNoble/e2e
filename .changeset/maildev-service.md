---
'@e2e-dev/maildev': patch
---

Add `@e2e-dev/maildev`, a service that runs MailDev so tests can read emails the app sends. `maildev()` starts MailDev's SMTP server and web UI on free loopback ports for the run and provides `url`, `smtp`, `createInbox()`, `messages(address)`, and `waitForMessage(address, { subject, timeout })`. Each email is plain data with `from`, `to`, `subject`, `date`, `text`, `html`, and the links in its body.
