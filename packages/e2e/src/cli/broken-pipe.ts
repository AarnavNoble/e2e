import type { Writable } from 'node:stream';

export function ignoreBrokenPipes(streams: readonly (Writable & { readonly isTTY?: boolean })[]): void {
  for (const stream of streams) {
    stream.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EPIPE' || (error.code === 'EIO' && stream.isTTY === true) || stream.listenerCount('error') > 1) return;
      throw error;
    });
  }
}
