import { API_URL } from './api';

// Sends an error that happened in this browser to the store, for the admin
// Errors page. Best effort and quiet: reporting must never cause problems of
// its own. Server errors (those with a digest) are already recorded on the
// server, so they aren't sent again.

const MAX_REPORTS_PER_PAGE_LOAD = 5;
const sent = new Set<string>();

export function reportError(error: unknown) {
  try {
    if (typeof window === 'undefined') return;
    const err = error instanceof Error ? error : new Error(String(error));
    if ((err as Error & { digest?: string }).digest) return;
    const key = `${err.name}:${err.message}`;
    if (sent.has(key) || sent.size >= MAX_REPORTS_PER_PAGE_LOAD) return;
    sent.add(key);

    fetch(`${API_URL}/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: err.name,
        message: err.message,
        stack: err.stack?.slice(0, 4000),
        path: window.location.pathname,
      }),
      // Still sent if the customer is leaving the page
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never let reporting throw
  }
}
