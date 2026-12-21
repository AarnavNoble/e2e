import type { BrowserContext, Download, Page } from 'playwright-core';
import { TestError } from '@e2e-dev/core/engine';

export function downloadTimeout(api: string, waitMs: number, triggerMs: number | undefined, started: number, count: number): TestError {
  if (triggerMs === undefined) return new TestError('ACTION_FAILED', `${api} exceeded its timeout of ${waitMs}ms`);
  if (started < count) {
    const progress = count === 1 ? 'no download' : `${started} of ${count} downloads`;
    return new TestError('ACTION_FAILED', `${progress} started within ${waitMs}ms; the trigger resolved after ${triggerMs}ms`);
  }
  const subject = count === 1 ? 'the download' : `${count} downloads`;
  return new TestError('ACTION_FAILED', `${subject} did not finish within ${waitMs}ms`);
}

export function onDownloads(context: BrowserContext, listener: (download: Download) => void): () => void {
  const watched = new Set<Page>();
  const watch = (page: Page): void => {
    watched.add(page);
    page.on('download', listener);
  };
  for (const page of context.pages()) watch(page);
  context.on('page', watch);
  return () => {
    context.off('page', watch);
    for (const page of watched) page.off('download', listener);
  };
}
