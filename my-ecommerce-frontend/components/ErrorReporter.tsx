'use client';

import { useEffect } from 'react';
import { reportError } from '@/src/lib/reportError';

// Browser noise that isn't a problem with the store
const IGNORED = [/^Script error\.?$/i, /ResizeObserver loop/i, /^Load failed$/i, /AbortError/i, /cancelled|canceled/i];

// Reports JavaScript errors in the customer's browser that no error page
// catches, such as a failing button, to the admin Errors page. Errors from
// browser extensions and other sites' scripts are ignored.
export function ErrorReporter() {
  useEffect(() => {
    const ignored = (message: string) => !message || IGNORED.some((pattern) => pattern.test(message));

    const onError = (event: ErrorEvent) => {
      // Only our own scripts; extensions and third-party scripts are not our bugs
      if (event.filename && !event.filename.startsWith(window.location.origin)) return;
      if (ignored(event.message)) return;
      reportError(event.error ?? new Error(event.message));
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message = reason instanceof Error ? reason.message : String(reason ?? '');
      if (ignored(message)) return;
      reportError(reason instanceof Error ? reason : new Error(message));
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
