import { API_URL } from './api';

// Tells the store which pages this browser looks at, for the admin Visitors
// page. A visit ends after this many minutes without a new page; the next page
// starts a new visit. Best effort and quiet: it must never get in a
// customer's way.
export const VISIT_IDLE_MINUTES = 30;

const VISITOR_KEY = 'sbh:visitor';
const VISIT_KEY = 'sbh:visit';

type CurrentVisit = { id: string; lastActive: number };

const randomId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

// Without storage (e.g. some private modes) the IDs last as long as the page
const memory: Record<string, string> = {};
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory[key] ?? null;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memory[key] = value;
  }
};

const visitorId = () => {
  let id = read(VISITOR_KEY);
  if (!id) {
    id = randomId();
    write(VISITOR_KEY, id);
  }
  return id;
};

// This browser's visitor ID, sent with an order so the admin Visitors page can
// put the buyer's name to this browser's visits (guests included)
export const getVisitorId = () => {
  try {
    return typeof window === 'undefined' ? undefined : visitorId();
  } catch {
    return undefined;
  }
};

// The current visit (shared by every tab), or a new one if the last went idle
const currentVisit = (): { id: string; isNew: boolean } => {
  const now = Date.now();
  let visit: CurrentVisit | null = null;
  try {
    visit = JSON.parse(read(VISIT_KEY) || 'null');
  } catch {
    visit = null;
  }
  const isNew = !visit?.id || typeof visit.lastActive !== 'number' || now - visit.lastActive > VISIT_IDLE_MINUTES * 60 * 1000;
  const id = isNew || !visit ? randomId() : visit.id;
  write(VISIT_KEY, JSON.stringify({ id, lastActive: now }));
  return { id, isNew };
};

// Chrome on Android hides the phone's model from its user agent but gives it
// to the page when asked
type UADataNavigator = Navigator & {
  userAgentData?: { mobile?: boolean; getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }> };
};
let modelPromise: Promise<string | undefined> | null = null;
const deviceModel = () => {
  modelPromise ??= (async () => {
    try {
      const data = (navigator as UADataNavigator).userAgentData;
      if (!data?.mobile || !data.getHighEntropyValues) return undefined;
      const { model } = await data.getHighEntropyValues(['model']);
      return model || undefined;
    } catch {
      return undefined;
    }
  })();
  return modelPromise;
};

const send = (body: Record<string, unknown>) =>
  fetch(`${API_URL}/visits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});

let lastPage = { path: '', at: 0 };

export async function trackPageVisit(path: string) {
  try {
    if (typeof window === 'undefined' || path.startsWith('/admin')) return;
    // The same page twice in a row within a moment (e.g. React running effects twice) is one view
    const now = Date.now();
    if (lastPage.path === path && now - lastPage.at < 2000) return;
    lastPage = { path, at: now };

    const visit = currentVisit();
    const landing = visit.isNew
      ? {
          referrer: document.referrer || undefined,
          utmSource: new URLSearchParams(window.location.search).get('utm_source') || undefined,
        }
      : {};
    await send({ sessionId: visit.id, visitorId: visitorId(), path, model: await deviceModel(), ...landing });
  } catch {
    // never let tracking throw
  }
}

// The visitor is leaving or switching away from the page: note how long the
// visit has lasted so far, without counting another page
export function trackVisitActivity() {
  try {
    const raw = read(VISIT_KEY);
    const visit: CurrentVisit | null = raw ? JSON.parse(raw) : null;
    if (!visit?.id || Date.now() - visit.lastActive > VISIT_IDLE_MINUTES * 60 * 1000) return;
    write(VISIT_KEY, JSON.stringify({ id: visit.id, lastActive: Date.now() }));
    void send({ sessionId: visit.id, ping: true });
  } catch {
    // never let tracking throw
  }
}
