import { afterEach, describe, expect, it, vi } from 'vitest';
import { SignalLadder } from '../../src/cli/signals.ts';

function terminalOn(stdin: boolean, stdout: boolean, stderr: boolean): () => void {
  const before = [process.stdin.isTTY, process.stdout.isTTY, process.stderr.isTTY] as const;
  process.stdin.isTTY = stdin;
  process.stdout.isTTY = stdout;
  process.stderr.isTTY = stderr;
  return () => {
    [process.stdin.isTTY, process.stdout.isTTY, process.stderr.isTTY] = before;
  };
}

describe('SignalLadder', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('interrupts on the first signal, forces on the second, exits on the third', () => {
    const exits: number[] = [];
    const ladder = new SignalLadder();
    const release = ladder.arm((code) => exits.push(code));
    try {
      process.emit('SIGINT');
      expect(ladder.interruptSignal.aborted).toBe(true);
      expect(ladder.forceSignal.aborted).toBe(false);
      expect(exits).toEqual([]);

      process.emit('SIGTERM');
      expect(ladder.forceSignal.aborted).toBe(true);
      expect(exits).toEqual([]);

      process.emit('SIGINT');
      expect(exits).toEqual([130]);
    } finally {
      release();
    }
  });

  it('counts one Ctrl-C delivered twice by npm as one interrupt, even with stdin and stdout redirected, and a later Ctrl-C still forces', () => {
    vi.useFakeTimers();
    const restore = terminalOn(false, false, true);
    const exits: number[] = [];
    const ladder = new SignalLadder();
    const release = ladder.arm((code) => exits.push(code));
    try {
      process.emit('SIGINT');
      process.emit('SIGINT');
      expect(ladder.interruptSignal.aborted).toBe(true);
      expect(ladder.forceSignal.aborted).toBe(false);

      vi.advanceTimersByTime(500);
      process.emit('SIGINT');
      expect(ladder.forceSignal.aborted).toBe(true);
      expect(exits).toEqual([]);
    } finally {
      release();
      restore();
    }
  });

  it('without a terminal, a program sending signals back to back climbs every rung', () => {
    vi.useFakeTimers();
    const restore = terminalOn(false, false, false);
    const exits: number[] = [];
    const ladder = new SignalLadder();
    const release = ladder.arm((code) => exits.push(code));
    try {
      process.emit('SIGINT');
      process.emit('SIGINT');
      expect(ladder.forceSignal.aborted).toBe(true);
      process.emit('SIGINT');
      expect(exits).toEqual([130]);
    } finally {
      release();
      restore();
    }
  });

  it('interrupts once however many times the terminal hangs up, and still forces on a later Ctrl-C', () => {
    const exits: number[] = [];
    const ladder = new SignalLadder();
    const release = ladder.arm((code) => exits.push(code));
    try {
      for (let hangup = 0; hangup < 3; hangup += 1) process.emit('SIGHUP');
      expect(ladder.interruptSignal.aborted).toBe(true);
      expect(ladder.forceSignal.aborted).toBe(false);
      expect(exits).toEqual([]);

      process.emit('SIGINT');
      expect(ladder.forceSignal.aborted).toBe(true);
    } finally {
      release();
    }
  });

  it('escalate climbs the same rungs without a signal, for a Ctrl-C delivered as a keypress', () => {
    const exits: number[] = [];
    const ladder = new SignalLadder();
    const exit = (code: number): void => void exits.push(code);
    ladder.escalate(exit);
    expect(ladder.interruptSignal.aborted).toBe(true);
    expect(ladder.forceSignal.aborted).toBe(false);
    ladder.escalate(exit);
    expect(ladder.forceSignal.aborted).toBe(true);
    expect(exits).toEqual([]);
    ladder.escalate(exit);
    expect(exits).toEqual([130]);
  });

  it('release removes its handlers', () => {
    const before = process.listenerCount('SIGINT');
    const release = new SignalLadder().arm(() => undefined);
    expect(process.listenerCount('SIGINT')).toBe(before + 1);
    release();
    expect(process.listenerCount('SIGINT')).toBe(before);
  });
});
