import type { Instrumentation } from 'next';

// Next.js calls this when a page fails on the server (API routes record their
// own errors in src/server/http.ts). The error goes to the admin Errors page.
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  // The database driver only runs in the Node.js runtime
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { recordError } = await import('./src/server/errorLog');
  const err = error as Error & { digest?: string };
  await recordError({ source: 'server', error: err, path: request.path, method: request.method, digest: err.digest });
};
