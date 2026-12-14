import { API_URL } from '@/src/lib/api';
import { setCachedUser } from '@/src/lib/session';

export type DeviceType = 'mobile' | 'tablet' | 'desktop' | 'other';

export interface DayCount {
  date: string;
  visits: number;
  visitors: number;
  pageViews: number;
}

export interface VisitStats {
  days: number;
  from: string;
  to: string;
  totals: {
    visits: number;
    visitors: number;
    pageViews: number;
    returningVisits: number;
    bounces: number;
    avgDurationSeconds: number;
  };
  today: DayCount;
  daily: DayCount[];
  devices: { type: DeviceType; visits: number }[];
  deviceNames: { name: string; visits: number }[];
  sources: { source: string | null; visits: number }[];
  countries: { country: string | null; visits: number }[];
  people: { customers: number; guests: number; anonymous: number };
  pages: { path: string; views: number }[];
}

export interface LoggedVisit {
  _id: string;
  visitor: string;
  // A customer account: signed in during the visit, or known from an order
  // placed on the same browser
  customer: { _id: string; name: string } | null;
  signedIn: boolean;
  // Someone who checked out as a guest on this browser
  guest: { name: string; search: string } | null;
  returning: boolean;
  startedAt: string;
  lastSeenAt: string;
  pageViews: number;
  pages: { path: string; at: string }[];
  landingPage: string;
  source?: string;
  deviceType: DeviceType;
  deviceName: string;
  os?: string;
  browser?: string;
  country?: string;
  city?: string;
}

export interface VisitLogPage {
  date: string;
  page: number;
  pageSize: number;
  total: number;
  visits: LoggedVisit[];
}

export const RANGES = [7, 14, 30, 90] as const;

// Days are Ghana days, and times are shown in Ghana time wherever the admin is
export const STORE_TIME_ZONE = 'Africa/Accra';

export const todayKey = () => new Date().toISOString().slice(0, 10);

export const shiftDay = (day: string, by: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
};

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: STORE_TIME_ZONE, ...options });

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: STORE_TIME_ZONE, hour: '2-digit', minute: '2-digit' });

export const formatDuration = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};

let countryNames: Intl.DisplayNames | null = null;
export const countryName = (code?: string | null) => {
  if (!code) return null;
  try {
    countryNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
};

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

// Fetches an admin API path; a lapsed session goes back to the login page
export async function fetchAdmin<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  if (res.status === 401) {
    setCachedUser(null);
    window.location.href = '/login?expired=true';
    throw new Error('Session expired');
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}
