/**
 * Playground app for dogfooding the e2e runner. No dependencies. The pages
 * live under `pages/` by group; this file serves them, the API, and the
 * cookie session. Any other path goes to the routes of the tests ported from
 * Playwright (`playwright/`).
 */

import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { layout } from './layout.mjs';
import { pages } from './pages/index.mjs';
import { playwrightRoutes } from './playwright/routes.mjs';
import { sendMail } from './smtp.mjs';

const PORT = Number(process.env.PORT ?? 4271);
const playwright = playwrightRoutes(PORT);

/** The tokens of the confirmation links `/signup` has sent. */
const signupTokens = new Set();

function parseCookies(request) {
  const header = request.headers.cookie ?? '';
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim().split('='))
      .filter((pair) => pair.length === 2),
  );
}

/** One page's document: its content rendered for `request`, in the shared layout. */
function render(path, request = {}) {
  const { title, body } = pages[path](request);
  return layout(title, body);
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${PORT}`);
  const send = (status, headers, body) => {
    response.writeHead(status, headers);
    response.end(body);
  };
  const html = (body) => send(200, { 'content-type': 'text/html; charset=utf-8' }, body);

  if (url.pathname === '/api/users') {
    send(
      200,
      { 'content-type': 'application/json' },
      JSON.stringify([{ name: 'Ada' }, { name: 'Grace' }, { name: 'Margaret' }]),
    );
    return;
  }
  if (url.pathname === '/files/report.csv') {
    send(
      200,
      { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename="report.csv"' },
      'id,name\n1,Ada\n2,Grace\n',
    );
    return;
  }
  if (url.pathname === '/login' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) body += chunk;
    const params = new URLSearchParams(body);
    if (params.get('username') === 'admin' && params.get('password') === 'admin-pass') {
      send(303, { 'set-cookie': 'session=admin; Path=/; HttpOnly', location: '/dashboard' });
    } else {
      html(render('/login', { failed: true }));
    }
    return;
  }
  if (url.pathname === '/signup' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) body += chunk;
    const email = new URLSearchParams(body).get('email') ?? '';

    // A strict shape keeps the address safe to echo into the page and to
    // write into the SMTP commands and headers.
    if (!/^[\w.+-]+@[\w.-]+$/.test(email)) {
      html(render('/signup', { error: 'Enter a valid email address' }));
      return;
    }
    if (process.env.SMTP_HOST === undefined || process.env.SMTP_PORT === undefined) {
      html(render('/signup', { error: 'Email is not set up: start the playground with SMTP_HOST and SMTP_PORT' }));
      return;
    }

    const token = randomUUID();
    const link = `http://127.0.0.1:${PORT}/signup/confirm?token=${token}`;
    signupTokens.add(token);

    try {
      await sendMail({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        from: 'no-reply@playground.test',
        to: email,
        subject: 'Confirm your email',
        text: `Confirm your email address: ${link}`,
        html: `<p>Confirm your email address:</p><p><a href="${link}">Confirm email</a></p>`,
      });
    } catch (error) {
      console.error('the confirmation email was not sent:', error);
      html(render('/signup', { error: 'The confirmation email was not sent' }));
      return;
    }

    html(render('/signup', { sent: email }));
    return;
  }
  if (url.pathname === '/signup/confirm') {
    html(render('/signup/confirm', { confirmed: signupTokens.has(url.searchParams.get('token')) }));
    return;
  }
  if (url.pathname === '/logout') {
    send(303, { 'set-cookie': 'session=; Path=/; Max-Age=0', location: '/login' });
    return;
  }
  if (url.pathname === '/dashboard') {
    const cookies = parseCookies(request);
    if (cookies.session !== 'admin') {
      send(303, { location: '/login' });
      return;
    }
    html(render('/dashboard', { user: 'admin' }));
    return;
  }

  if (!(url.pathname in pages)) {
    await playwright.handle(request, response);
    return;
  }
  html(render(url.pathname));
});

server.on('upgrade', playwright.upgrade);

server.listen(PORT, '127.0.0.1', () => {
  console.log(`playground listening on http://127.0.0.1:${PORT}`);
});
