import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from '@e2e-dev/electron';
import { credentials, expect } from 'e2e';

/** The page's document, as far as these tests read it: the project compiles without the DOM library. */
interface PageGlobals {
  readonly document: { readonly title: string; querySelector(selector: string): { readonly type: string } | null };
}

/** What a rejected step threw, for checking its code. */
function failure(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(() => undefined, (error: unknown) => error);
}

test.describe('electron.launch', () => {
  test('gives the test its data directory before the app runs, and launches on what it put there', async ({ electron }) => {
    expect(existsSync(electron.userDataDir)).toBe(true);
    writeFileSync(path.join(electron.userDataDir, 'seeded'), 'by the test');
    await electron.launch();
    const read = await electron.evaluate(({ app }) => {
      const fs = process.getBuiltinModule('node:fs');
      const file = process.getBuiltinModule('node:path').join(app.getPath('userData'), 'seeded');
      return fs.readFileSync(file, 'utf8');
    });
    expect(read).toBe('by the test');
  });

  test('adds arguments and variables of the test\'s own, and keeps them through a restart', async ({ app, screen, electron }) => {
    const launched = (): Promise<{ readonly args: readonly string[]; readonly mode: string | undefined }> =>
      electron.evaluate(() => ({ args: process.argv.filter((argument) => argument.startsWith('--greeting=') || argument === '--per-test'), mode: process.env['TESTBED_MODE'] }));
    await electron.launch({ launchArguments: ['--per-test'], env: { TESTBED_MODE: 'per-test' } });
    await expect(screen.getByRole('heading', 'Hello from e2e')).toBeVisible();
    // After the target's own arguments, and over the engine's `env`, which is still there.
    expect(await launched()).toEqual({ args: ['--greeting=Hello from e2e', '--per-test'], mode: 'per-test' });
    expect(await electron.evaluate(() => process.env['E2E_ELECTRON_HIDDEN'])).toBeDefined();
    await app.restart();
    expect(await launched()).toEqual({ args: ['--greeting=Hello from e2e', '--per-test'], mode: 'per-test' });
  });

  test('starts the app\'s process in the directory the test names', async ({ electron }) => {
    await electron.launch({ cwd: 'app' });
    expect(await electron.evaluate(() => process.cwd())).toMatch(/electron-testbed[\\/]app$/);
  });

  test('starts the next test without them', async ({ app, screen, electron }) => {
    await app.open();
    await expect(screen.getByRole('heading', 'Hello from e2e')).toBeVisible();
    expect(await electron.evaluate(() => process.env['TESTBED_MODE'] ?? null)).toBeNull();
  });

  test('refuses an argument the engine owns, a variable it never sets, and an option it does not know', async ({ electron }) => {
    expect(await failure(electron.launch({ launchArguments: ['--user-data-dir=/tmp/elsewhere'] }))).toMatchObject({ code: 'INVALID_ARGUMENT', message: expect.stringContaining('electron.launch({ launchArguments })') });
    expect(await failure(electron.launch({ launchArguments: ['-user-data-dir=/tmp/elsewhere'] }))).toMatchObject({ code: 'INVALID_ARGUMENT', message: expect.stringContaining('--user-data-dir') });
    expect(await failure(electron.launch({ launchArguments: ['--inspect-port=9229'] }))).toMatchObject({ code: 'INVALID_ARGUMENT', message: expect.stringContaining('--inspect-port') });
    expect(await failure(electron.launch({ launchArguments: ['--inspect-brk-node'] }))).toMatchObject({ code: 'INVALID_ARGUMENT', message: expect.stringContaining('--inspect-brk-node') });
    expect(await failure(electron.launch({ env: { TOKEN: credentials.user('ada').password as never } }))).toMatchObject({ code: 'POLICY_DENIED' });
    expect(await failure(electron.launch({ env: { NODE_OPTIONS: '--inspect' } }))).toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await failure(electron.launch({ env: { 'NODE_OPTIONS=--inspect': '1' } }))).toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await failure(electron.launch({ env: { '': '1' } }))).toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await failure(electron.launch({ cwd: 'no-such-directory' }))).toMatchObject({ code: 'INVALID_ARGUMENT', message: expect.stringContaining('not a directory') });
    expect(await failure(electron.launch({ headless: true } as never))).toMatchObject({ code: 'INVALID_ARGUMENT' });
  });
});

test.describe('the app not running', () => {
  test('has no active window to hand out', async ({ electron }) => {
    let thrown: unknown;
    try {
      electron.activeWindow();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ code: 'INVALID_STATE' });
  });
});

test.describe('electron.keyboard and a window\'s page', () => {
  test.beforeEach(async ({ app }) => {
    await app.open();
  });

  test('types and presses into whatever holds focus, with a held modifier', async ({ screen, electron }) => {
    const username = screen.getByRole('textbox', 'Username');
    await username.focus();
    await electron.keyboard.type('ada', { delay: 5 });
    await expect(username).toHaveValue('ada');
    await electron.keyboard.down('Shift');
    await electron.keyboard.press('ArrowLeft');
    await electron.keyboard.up('Shift');
    await electron.keyboard.press('Backspace');
    await expect(username).toHaveValue('ad');
    await electron.keyboard.press('ControlOrMeta+A');
    await electron.keyboard.insertText('grace');
    await expect(username).toHaveValue('grace');
    // A chord with a modifier the test holds leaves it held: the next arrow still selects.
    await username.fill('ada');
    await electron.keyboard.down('Shift');
    await electron.keyboard.press('Shift+ArrowLeft');
    await electron.keyboard.press('ArrowLeft');
    await electron.keyboard.up('Shift');
    await electron.keyboard.press('Backspace');
    await expect(username).toHaveValue('a');
    expect(await failure(electron.keyboard.down('NoSuchKey'))).toMatchObject({ code: 'UNSUPPORTED_CAPABILITY' });
    expect(await failure(electron.keyboard.type(credentials.user('ada').password as never))).toMatchObject({ code: 'POLICY_DENIED' });
  });

  test('carries held keys and mouse buttons across windows, and releases them on up or window close', async ({ screen, electron }) => {
    const first = electron.activeWindow();
    const settings = await electron.waitForWindow(() => screen.getByRole('button', 'Open settings').tap());
    const watchPointer = (window: typeof first): Promise<void> =>
      window.evaluate(() => {
        const win = globalThis as unknown as {
          addEventListener(type: string, fn: (event: { buttons: number; shiftKey: boolean }) => void): void;
          lastMove?: [number, boolean];
          lastWheel?: [number, boolean];
        };
        win.addEventListener('mousemove', (event) => {
          win.lastMove = [event.buttons, event.shiftKey];
        });
        win.addEventListener('wheel', (event) => {
          win.lastWheel = [event.buttons, event.shiftKey];
        });
      });
    await watchPointer(first);
    await watchPointer(settings);

    await first.activate();
    await electron.mouse.move(400, 20);
    await electron.mouse.down();
    const username = screen.getByRole('textbox', 'Username');
    await username.focus();
    await electron.keyboard.type('abc');
    await electron.keyboard.down('Shift');

    await settings.activate();
    await electron.mouse.move(40, 20);
    await electron.mouse.wheel(0, 30);
    await expect.poll(() => settings.evaluate(() => [(globalThis as { lastMove?: [number, boolean] }).lastMove, (globalThis as { lastWheel?: [number, boolean] }).lastWheel])).toEqual([
      [1, true],
      [1, true],
    ]);
    await electron.keyboard.up('Shift');
    await electron.mouse.up();

    await first.activate();
    await electron.keyboard.press('ArrowLeft');
    await electron.keyboard.press('Backspace');
    await electron.mouse.move(420, 20);
    await expect(username).toHaveValue('ac');
    expect(await first.evaluate(() => (globalThis as { lastMove?: [number, boolean] }).lastMove)).toEqual([0, false]);

    await settings.activate();
    await electron.keyboard.down('Shift');
    await electron.mouse.down();
    await settings.close();
    await electron.mouse.move(430, 20);
    expect(await first.evaluate(() => (globalThis as { lastMove?: [number, boolean] }).lastMove)).toEqual([0, false]);

    // Presses queued behind delayed typing on a window that closes before they run reject without leaving input held.
    const reopened = await electron.waitForWindow(() => screen.getByRole('button', 'Open settings').tap());
    const slowTyping = failure(electron.keyboard.type('abcdefghij', { delay: 120 }));
    const queuedShift = failure(electron.keyboard.down('Shift'));
    const queuedMouse = failure(electron.mouse.down());
    await new Promise((resolve) => setTimeout(resolve, 40));
    await reopened.close();
    expect(await slowTyping).toBeDefined();
    expect(await queuedShift).toBeDefined();
    expect(await queuedMouse).toBeDefined();
    await electron.mouse.move(440, 20);
    expect(await first.evaluate(() => (globalThis as { lastMove?: [number, boolean] }).lastMove)).toEqual([0, false]);

    // Releases queued on a closing window reject without clearing input still held in the surviving window.
    const closingForUp = await electron.waitForWindow(() => screen.getByRole('button', 'Open settings').tap());
    await first.activate();
    await electron.keyboard.down('Shift');
    await electron.mouse.down();
    await closingForUp.activate();
    const slowTypingForUp = failure(electron.keyboard.type('abcdefghij', { delay: 120 }));
    const rejectedShiftUp = failure(electron.keyboard.up('Shift'));
    const rejectedMouseUp = failure(electron.mouse.up());
    await new Promise((resolve) => setTimeout(resolve, 40));
    await closingForUp.close();
    expect(await slowTypingForUp).toBeDefined();
    expect(await rejectedShiftUp).toBeDefined();
    expect(await rejectedMouseUp).toBeDefined();
    await electron.mouse.move(450, 20);
    expect(await first.evaluate(() => (globalThis as { lastMove?: [number, boolean] }).lastMove)).toEqual([1, true]);
    await electron.keyboard.up('Shift');
    await electron.mouse.up();

    // If the window that held input also closes before a pending release on another window rejects, nothing revives.
    const holder = await electron.waitForWindow(() => screen.getByRole('button', 'Open settings').tap());
    await first.activate();
    const releaser = await electron.waitForWindow(() => screen.getByRole('button', 'Open settings').tap());
    await holder.activate();
    await electron.keyboard.down('Shift');
    await electron.mouse.down();
    await releaser.activate();
    const slowReleaser = failure(electron.keyboard.type('abcdefghij', { delay: 120 }));
    const doomedShiftUp = failure(electron.keyboard.up('Shift'));
    const doomedMouseUp = failure(electron.mouse.up());
    await new Promise((resolve) => setTimeout(resolve, 40));
    await holder.close();
    await releaser.close();
    await Promise.all([slowReleaser, doomedShiftUp, doomedMouseUp]);
    await first.activate();
    await electron.mouse.move(460, 20);
    expect(await first.evaluate(() => (globalThis as { lastMove?: [number, boolean] }).lastMove)).toEqual([0, false]);
  });

  test('runs code in the active window\'s page, with its argument and its own error', async ({ electron }) => {
    const window = electron.activeWindow();
    expect(window.isActive()).toBe(true);
    expect(await window.evaluate(() => (globalThis as unknown as PageGlobals).document.title)).toBe('Sign In');
    expect(await window.evaluate((name: string) => (globalThis as unknown as PageGlobals).document.querySelector(`[name=${name}]`)?.type, 'password')).toBe('password');
    expect(await window.evaluate(async () => await Promise.resolve({ nested: [1, 2] }))).toEqual({ nested: [1, 2] });
    expect(await failure(window.evaluate(() => { throw new Error('from the page'); }))).toMatchObject({ code: 'EVALUATE_FAILED', message: expect.stringContaining('from the page') });
    expect(await failure(window.evaluate((held: unknown) => held, { nested: [credentials.user('ada').password] }))).toMatchObject({ code: 'POLICY_DENIED' });
    // What comes back is plain data, as from the main process: a bigint as its digits, a function left out.
    expect(await window.evaluate(() => ({ big: 10n, run: () => 1, kept: 'yes' }))).toEqual({ big: '10', kept: 'yes' });
    // The new document is there when reload() resolves: what the old one held is gone, with no wait.
    await window.evaluate(() => {
      (globalThis as { marked?: boolean }).marked = true;
    });
    await window.reload();
    expect(await window.evaluate(() => (globalThis as { marked?: boolean }).marked ?? null)).toBeNull();
    expect(await window.evaluate(() => (globalThis as unknown as { document: { readyState: string } }).document.readyState)).toBe('complete');
  });

  test('moves, presses, and scrolls with the mouse where the test points it', async ({ screen, electron }) => {
    const box = await screen.getByRole('button', 'Add one').boundingBox();
    if (box === null) throw new Error('the button has no box');
    await electron.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await electron.mouse.down();
    await electron.mouse.up();
    await expect(screen.getByTestId('count')).toHaveText('1');
    // A right press is no click.
    await electron.mouse.down({ button: 'right' });
    await electron.mouse.up({ button: 'right' });
    await expect(screen.getByTestId('count')).toHaveText('1');
    const scrolled = (): Promise<number> => electron.activeWindow().evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY);
    const before = await scrolled();
    await electron.mouse.wheel(0, 200);
    await expect.poll(scrolled).toBeGreaterThan(before);
    expect(await failure(electron.mouse.move(Number.NaN, 0))).toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await failure(electron.mouse.down({ button: 'side' as never }))).toMatchObject({ code: 'INVALID_ARGUMENT' });
  });
});
