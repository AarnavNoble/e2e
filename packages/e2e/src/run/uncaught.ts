import { isAbandonedRejection } from '@e2e-dev/core/lib/internal/abandoned';
import { classifyError, InfrastructureError, type E2EError } from '@e2e-dev/core/lib/internal/errors';

export function catchUncaughtErrors(receive: (error: E2EError) => void): () => void {
  const report = (what: string, cause: unknown): void =>
    receive(new InfrastructureError('UNCAUGHT_ERROR', `${what} in the runner process: ${classifyError(cause).message}`, { cause }));
  const onException = (cause: unknown): void => report('uncaught exception', cause);
  const onRejection = (cause: unknown): void => {
    if (!isAbandonedRejection(cause)) report('unhandled rejection', cause);
  };
  process.on('uncaughtException', onException);
  process.on('unhandledRejection', onRejection);
  return () => {
    process.off('uncaughtException', onException);
    process.off('unhandledRejection', onRejection);
  };
}
