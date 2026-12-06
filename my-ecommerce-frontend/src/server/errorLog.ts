import crypto from 'crypto';
import { connectDB } from './db';
import { ErrorEvent, Notification, type ErrorSource } from './models';
import { notifyAdmins } from './notifications';

// Records an error so it shows on the admin Errors page. Identical errors are
// grouped into one entry with a count. Never throws: recording an error must
// never cause another one.

const LIMITS = { name: 100, message: 500, stack: 4000, path: 300, method: 10, digest: 100 };
// Browser reports come from the public; past this many groups, new kinds of
// browser errors are dropped (existing ones still count), so a flood can't
// fill the database
const MAX_GROUPS = 1000;
// At most one "new error" notification per this many minutes
const ALERT_EVERY_MINUTES = 15;
export const ERROR_ALERT_TITLE = 'New error on the site ⚠️';

const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : undefined);

// Removes anything that could identify a customer: order-link tokens and other
// long hex strings, email addresses and phone numbers
export const scrub = (text: string) =>
  text
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\b[a-f0-9]{32,}\b/gi, '[token]')
    .replace(/(?<![\w.])\+?\d[\d\s-]{7,}\d(?![\w.])/g, '[number]');

// The page or API path without its query string, scrubbed the same way
export const cleanPath = (path: unknown) => {
  if (typeof path !== 'string' || !path) return undefined;
  return scrub(path.split(/[?#]/)[0]).slice(0, LIMITS.path);
};

// Errors that differ only in IDs or numbers (e.g. a product ID) are the same problem
const forGrouping = (text = '') => text.replace(/\b[a-f0-9]{24}\b/gi, ':id').replace(/\d+/g, '0');

export type ErrorReport = {
  source: ErrorSource;
  error?: unknown;
  name?: string;
  message?: string;
  stack?: string;
  path?: string;
  method?: string;
  digest?: string;
};

export async function recordError(report: ErrorReport) {
  try {
    const err = report.error instanceof Error ? report.error : undefined;
    const name = clip(report.name ?? err?.name ?? 'Error', LIMITS.name) || 'Error';
    const rawMessage = report.message ?? err?.message ?? (report.error !== undefined && !err ? String(report.error) : '');
    const message = scrub(rawMessage).slice(0, LIMITS.message);
    const stack = clip(report.stack ?? err?.stack, LIMITS.stack);
    const path = cleanPath(report.path);
    const method = clip(report.method?.toUpperCase(), LIMITS.method);
    const digest = clip(report.digest ?? (err as { digest?: unknown } | undefined)?.digest, LIMITS.digest);

    const fingerprint = crypto
      .createHash('sha256')
      .update([report.source, name, forGrouping(message), forGrouping(path)].join('|'))
      .digest('hex');

    await connectDB();
    const now = new Date();
    const latest = {
      lastSeen: now,
      message,
      resolved: false,
      ...(stack ? { stack: scrub(stack) } : {}),
      ...(path ? { path } : {}),
      ...(method ? { method } : {}),
      ...(digest ? { digest } : {}),
    };

    // An error seen before: count it (and reopen it if it had been resolved)
    const previous = await ErrorEvent.findOneAndUpdate({ fingerprint }, { $inc: { count: 1 }, $set: latest });
    if (previous) {
      if (previous.resolved) await alertAdmins(report.source, message, path, true);
      return;
    }

    if (report.source === 'client' && (await ErrorEvent.estimatedDocumentCount()) >= MAX_GROUPS) return;

    const created = await ErrorEvent.updateOne(
      { fingerprint },
      { $inc: { count: 1 }, $set: latest, $setOnInsert: { fingerprint, source: report.source, name, firstSeen: now } },
      { upsert: true },
    );
    // Only the request that created the group alerts (two at once can race here)
    if (created.upsertedCount === 1) await alertAdmins(report.source, message, path, false);
  } catch (error) {
    console.error('Could not record an error:', error);
  }
}

const SOURCE_LABELS: Record<ErrorSource, string> = { server: 'A page', api: 'A request', client: "A customer's browser" };

async function alertAdmins(source: ErrorSource, message: string, path: string | undefined, reopened: boolean) {
  const since = new Date(Date.now() - ALERT_EVERY_MINUTES * 60 * 1000);
  if (await Notification.exists({ title: ERROR_ALERT_TITLE, createdAt: { $gte: since } })) return;
  const what = message || 'an unknown error';
  await notifyAdmins(
    ERROR_ALERT_TITLE,
    `${SOURCE_LABELS[source]} hit ${reopened ? 'a resolved error again' : 'a new error'}${path ? ` on ${path}` : ''}: ${what.slice(0, 140)}. See Admin → Errors.`,
    'system',
  );
}
